#!/usr/bin/env python3
"""Verify a GenRank weekly snapshot against the saved raw API responses.

    python3 scripts/verify_snapshot.py data/week-latest.json
    python3 scripts/verify_snapshot.py data/week-latest.json --raw-dir data/raw/2026-12-20 --report data/verification.txt

Checks (all counted in the report):
 A. 파일·신원        schema, source, week, methodology, JSON/JS identity, key scan,
                    provenance file hashes (SHA-256), byte sizes, ETag
 B. 원본↔스냅샷     every one of the saved raw API responses matches the snapshot
 C. 스냅샷 내부      structure and internal consistency
 D. 화면 숫자↔원본  the numbers shown on screen, recomputed from the raw files
 E. 무료 후보·판정   free/국비 candidate keyword rule and payment-verdict inputs A·B·T

Writes a human-readable report (data/verification.txt) and a tiny summary script
(data/verification.js → window.__GENRANK_VERIFICATION__) for the site's
「데이터 검증」 fold. No API calls, no key needed.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_genrank import derive_history, encode_cells, slim_response, week_label  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
KEY_PATTERN = re.compile(r"grk_[A-Za-z0-9]{8,}")
OFFICIAL_TYPES = {"public", "reference"}
FREE_PATTERN = re.compile(
    r"(내일배움카드|국민내일배움|평생학습|K-MOOC|EBS|HRD|고용24|내일센터|일자리\s*지원센터|GSEEK|경기도\s*지식|무료|국비|장학)"
)
CORE_SCENARIO_IDS = ["office", "coding", "senior"]
GROUPS = {
    "A": "A. 파일·신원",
    "B": "B. 원본↔스냅샷",
    "C": "C. 스냅샷 내부",
    "D": "D. 화면 숫자↔원본",
    "E": "E. 무료후보·판정입력",
}


class Checker:
    def __init__(self):
        self.items = []
        self.rows = []

    def check(self, group: str, name: str, ok: bool, detail: str = "") -> bool:
        self.items.append({"group": group, "name": name, "ok": bool(ok), "detail": str(detail)})
        return bool(ok)

    def row(self, sid: str, label: str, screen: str, source: str, raw_value: str, ok: bool) -> None:
        self.rows.append({"sid": sid, "label": label, "screen": screen, "source": source, "raw_value": raw_value, "ok": bool(ok)})

    def passed(self) -> int:
        return sum(1 for x in self.items if x["ok"])

    def total(self) -> int:
        return len(self.items)

    def group_counts(self):
        out = {}
        for g in GROUPS:
            items = [x for x in self.items if x["group"] == g]
            out[g] = {"passed": sum(1 for x in items if x["ok"]), "total": len(items)}
        return out


# ---------------------------------------------------------------------------
# Helpers shared with the app's calculation rules
# ---------------------------------------------------------------------------

def family_key(name: str):
    """Mirror of familyKey() in app.js: ('컴퓨터활용능력', True) for '… 자격증' names."""
    s = str(name or "").strip()
    m = re.match(r"^(.+?)\s+자격증$", s)
    if m:
        return m.group(1).strip(), True
    return s, False


def is_variant_of(a: str, b: str) -> bool:
    x, y = str(a or "").strip(), str(b or "").strip()
    if not x or not y or x == y:
        return False
    ab, ag = family_key(x)
    bb, bg = family_key(y)
    if ab == bb:
        return True
    if ag and (bb == ab or bb.startswith(ab + " ")):
        return True
    if bg and (ab == bb or ab.startswith(bb + " ")):
        return True
    return False


def consensus_from_snapshot(sc, active_ids):
    ents = sc.get("entities") or []
    cells = (sc.get("cells_4w") or {}).get("cells") or []
    cm = (sc.get("cells_4w") or {}).get("models") or []
    per = {}
    for ei, mi, mentions, trials, _mr in cells:
        mid = cm[mi] if 0 <= mi < len(cm) else None
        if mid not in active_ids:
            continue
        e = ents[ei]
        row = per.setdefault(ei, {"id": e.get("id"), "name": e.get("name"), "mentioning": 0, "total": 0, "trials": 0})
        row["total"] += mentions
        row["trials"] += trials
        if mentions > 0:
            row["mentioning"] += 1
    return sorted(per.values(), key=lambda r: (-r["mentioning"], -r["total"], r["name"]))


def consensus_from_raw(results_raw, active_ids):
    ents = results_raw.get("entities") or []
    by_id = {e.get("id"): e for e in ents}
    per = {}
    for c in (results_raw.get("cells_4w") or {}).get("cells") or []:
        mid = c.get("model_id")
        if mid not in active_ids:
            continue
        eid = c.get("entity_id")
        e = by_id.get(eid)
        if not e:
            continue
        row = per.setdefault(eid, {"id": eid, "name": e.get("name"), "mentioning": 0, "total": 0, "trials": 0})
        row["total"] += int(c.get("mentions") or 0)
        row["trials"] += int(c.get("trials") or 0)
        if int(c.get("mentions") or 0) > 0:
            row["mentioning"] += 1
    return sorted(per.values(), key=lambda r: (-r["mentioning"], -r["total"], r["name"]))


def first_pick_counts(first_picks, consensus):
    rows, by_name = [], {}
    for p in first_picks or []:
        first = p.get("first") or {}
        name = first.get("name")
        if not name:
            continue
        row = by_name.get(name)
        if not row:
            row = {"name": name, "id": first.get("id") or "", "count": 0}
            by_name[name] = row
            rows.append(row)
        row["count"] += 1
    cons = {r["name"]: r for r in consensus}
    for r in rows:
        cr = cons.get(r["name"])
        r["mentioning"] = cr["mentioning"] if cr else 0
        r["total"] = cr["total"] if cr else 0
    return sorted(rows, key=lambda r: (-r["count"], -r["mentioning"], -r["total"], r["name"]))


def default_cert_for(first_picks, consensus):
    top = first_pick_counts(first_picks, consensus)[0]
    for r in consensus:
        if (top.get("id") and r.get("id") == top["id"]) or r.get("name") == top["name"]:
            return r
    return {"id": top.get("id") or "", "name": top["name"], "mentioning": 0, "total": 0}


def first_pick_summary(counts, cert_name):
    row = next((r for r in counts if r["name"] == cert_name), None)
    if not row:
        return 0, 0
    variants = [r for r in counts if r is not row and r["count"] < row["count"] and is_variant_of(r["name"], cert_name)]
    return row["count"], sum(v["count"] for v in variants)


def agreement_level(cert_row, fp_count, fp_variant_count, total_models):
    if not cert_row:
        return 0
    mention_hi = cert_row["mentioning"] >= total_models - 1
    combined = fp_count + fp_variant_count
    if mention_hi and combined >= 4:
        return 2
    if mention_hi or combined >= 3:
        return 1
    return 0


def response_citation_evidence(responses, active_ids):
    total = official = 0
    models_with_official = []
    for r in responses or []:
        if r.get("model_id") not in active_ids:
            continue
        cites = r.get("citations") or []
        total += len(cites)
        o = sum(1 for c in cites if c.get("type") in OFFICIAL_TYPES)
        official += o
        if o:
            models_with_official.append(r.get("model_id"))
    share = round(official / total * 100) if total else 0
    if not total:
        level = "none"
    elif share >= 50:
        level = "good"
    elif share >= 25:
        level = "mid"
    else:
        level = "weak"
    return {"total": total, "official": official, "share": share, "level": level, "models": models_with_official}


def category_citation_evidence(category, active_ids):
    cit = (category or {}).get("citations") or {}
    total = official = 0
    for t in cit.get("types") or []:
        is_official = t.get("type") in OFFICIAL_TYPES
        for b in t.get("by_model") or []:
            if b.get("model_id") not in active_ids:
                continue
            n = int(b.get("responses") or 0)
            total += n
            if is_official:
                official += n
    share = round(official / total * 100) if total else 0
    return {"total": total, "official": official, "share": share}


def free_candidates(consensus):
    rows = [r for r in consensus if FREE_PATTERN.search(r["name"]) and r["total"] > 0]
    return sorted(rows, key=lambda r: (-r["mentioning"], -r["total"], r["name"]))


def trend_signal_for(cert, weekly):
    """Mirror of buildVerdictData() ③ in app.js (returns level + numbers)."""
    series = []
    for w in weekly:
        row = next((r for r in w.get("ranking") or [] if r.get("name") == cert["name"] or (cert.get("id") and r.get("entity_id") == cert["id"])), None)
        if not row or not (row.get("mentioned_by") or 0) > 0:
            series.append(None)
            continue
        series.append({
            "week": w.get("week_start"),
            "share": round((row.get("share") or 0) * 100),
            "count": row.get("mentioned_by") or 0,
            "panel": w.get("panel_size") or 6,
            "rank": row.get("rank"),
        })
    if not weekly:
        return {"level": "mid", "sig": 1, "cur": None, "delta": 0}
    last_idx = len(weekly) - 1
    cur = series[last_idx]
    present = [i for i, x in enumerate(series) if x]
    first = series[present[0]] if present else None
    if not cur:
        return {"level": "low", "sig": 0, "cur": None, "delta": 0}
    w3 = series[max(0, last_idx - 3)]
    delta3 = (cur["share"] - w3["share"]) if w3 else 0
    long_delta = (cur["share"] - first["share"]) if first else 0
    return {"level": None, "sig": None, "cur": cur, "w3": w3, "delta3": delta3, "long_delta": long_delta, "present": len(present)}


def trend_level(cert, weekly, week_change):
    t = trend_signal_for(cert, weekly)
    if t["cur"] is None:
        return t["level"], t["sig"], t
    wc = next((m for m in week_change or [] if m.get("name") == cert["name"] or (cert.get("id") and m.get("entity_id") == cert["id"])), None)
    rank_delta = wc.get("delta", 0) if wc else 0
    cur = t["cur"]
    delta3, long_delta = t["delta3"], t["long_delta"]
    if cur["share"] >= 80 and rank_delta >= 0:
        level = "good"
    elif delta3 >= 10 and rank_delta >= -1:
        level = "good"
    elif (delta3 <= -10 or rank_delta <= -2) and long_delta < 20:
        level = "low"
    elif delta3 <= -10 or rank_delta <= -2:
        level = "mid"
    elif long_delta >= 20 and rank_delta >= 0:
        level = "good"
    else:
        level = "mid"
    t["wc"] = wc
    t["rank_delta"] = rank_delta
    return level, {"good": 2, "mid": 1, "low": 0}[level], t


# ---------------------------------------------------------------------------
# Raw file lookup
# ---------------------------------------------------------------------------

def load_raw(raw_dir, provenance):
    entries = []
    for meta in provenance.get("requests") or []:
        full = os.path.join(raw_dir, meta.get("file") or "")
        if not os.path.isfile(full):
            entries.append((meta, None, None))
            continue
        with open(full, "rb") as fh:
            body = fh.read()
        try:
            parsed = json.loads(body.decode("utf-8"))
        except Exception:
            parsed = None
        entries.append((meta, body, parsed))
    return entries


def find_raw(raw, path, **qparams):
    for meta, body, parsed in raw:
        if str(meta.get("path") or "").lstrip("/") != path.lstrip("/"):
            continue
        q = urllib.parse.parse_qs(meta.get("query") or "")
        if all(str(v) in q.get(k, []) for k, v in qparams.items()):
            return meta, body, parsed
    return None, None, None


def canon(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

def run_checks(snapshot_path: str, raw_dir: str, report_path: str):
    ck = Checker()
    raw_text = open(snapshot_path, encoding="utf-8").read()
    snapshot_bytes = open(snapshot_path, "rb").read()
    snapshot_sha = hashlib.sha256(snapshot_bytes).hexdigest()
    data = json.loads(raw_text)
    base_dir = os.path.dirname(os.path.abspath(snapshot_path))
    prov = data.get("provenance") or {}
    raw = load_raw(raw_dir, prov)

    # ---------------- A. 파일·신원 ----------------
    ck.check("A", "schema == 1", data.get("schema") == 1, str(data.get("schema")))
    ck.check("A", "source.name == GenRank.com", (data.get("source") or {}).get("name") == "GenRank.com", str((data.get("source") or {}).get("name")))
    week_start = data.get("week_start")
    try:
        is_sunday = dt.date.fromisoformat(week_start).weekday() == 6
    except Exception:
        is_sunday = False
    ck.check("A", "week_start가 일요일(KST 시작)", is_sunday, str(week_start))
    ck.check("A", "week_label 일치", data.get("week_label") == week_label(week_start), f"{data.get('week_label')} == {week_label(week_start)}")
    cur_m = ((data.get("methodology") or {}).get("current") or {}).get("version")
    ck.check("A", "방법론 버전 있음", bool(cur_m), f"v{cur_m}")

    week_json = os.path.join(base_dir, f"week-{week_start}.json")
    same_edition = os.path.isfile(week_json) and open(week_json, "rb").read() == snapshot_bytes
    ck.check("A", "week-latest.json == week-{date}.json (바이트)", same_edition, os.path.basename(week_json))

    week_js = os.path.join(base_dir, f"week-{week_start}.js")
    latest_js = os.path.join(base_dir, "week-latest.js")
    js_payload = None
    for js_path in (latest_js, week_js):
        if os.path.isfile(js_path):
            txt = open(js_path, encoding="utf-8").read().strip()
            prefix = "window.__GENRANK_SNAPSHOT__="
            if txt.startswith(prefix):
                js_payload = json.loads(txt[len(prefix):].rstrip(";"))
                break
    ck.check("A", "week-latest.js payload == snapshot JSON", js_payload is not None and canon(js_payload) == canon(data), "window.__GENRANK_SNAPSHOT__")

    ck.check("A", "스냅샷에 API 키 패턴(grk_) 없음", KEY_PATTERN.search(raw_text) is None, "0 matches")
    ck.check("A", "원본 응답 디렉터리 존재", os.path.isdir(raw_dir), raw_dir)
    reqs = prov.get("requests") or []
    ck.check("A", "provenance 응답 수 == 25", prov.get("response_count") == 25 and len(reqs) == 25, f"{prov.get('response_count')} / {len(reqs)}")
    ck.check("A", "원본 파일 SHA-256·바이트 일치", bool(raw) and all(
        body is not None and hashlib.sha256(body).hexdigest() == meta.get("sha256") and len(body) == meta.get("bytes")
        for meta, body, _ in raw
    ), f"{sum(1 for meta, body, _ in raw if body is not None and hashlib.sha256(body).hexdigest() == meta.get('sha256'))}/{len(raw)}")
    ck.check("A", "원본 25개 ETag 기록", bool(reqs) and all(bool(m.get("etag")) for m in reqs), f"{sum(1 for m in reqs if m.get('etag'))}/{len(reqs)}")
    ck.check("A", "원본 25개 HTTP 200", bool(reqs) and all(m.get("status") == 200 for m in reqs), f"{sum(1 for m in reqs if m.get('status') == 200)}/{len(reqs)}")
    ck.check("A", "원본 응답에 API 키 패턴(grk_) 없음", bool(raw) and all(body is None or KEY_PATTERN.search(body.decode("utf-8", "ignore")) is None for _, body, _ in raw), "0 matches")
    ck.check("A", "provenance raw_dir == raw/{week}", prov.get("raw_dir") == f"raw/{week_start}", str(prov.get("raw_dir")))

    # ---------------- B. 원본↔스냅샷 ----------------
    models = data.get("models") or []
    model_ids = [m.get("model_id") for m in models]
    categories = data.get("categories") or {}
    scenarios = data.get("scenarios") or []

    # /models
    _m, _b, rj = find_raw(raw, "models")
    ok = False
    if rj:
        rm = rj.get("models") or []
        keys = ("model_id", "name", "provider", "weight", "web_search", "collection", "effective_from")
        ok = [{k: x.get(k) for k in keys} for x in rm] == [{k: x.get(k) for k in keys} for x in models]
    ck.check("B", "GET /models → models 일치", ok, f"{len(models)}곳")

    # /methodology
    _m, _b, rj = find_raw(raw, "methodology")
    ok = False
    if rj:
        rc, rn = rj.get("current") or {}, rj.get("next") or {}
        mc = (data.get("methodology") or {}).get("current") or {}
        mn = (data.get("methodology") or {}).get("next") or {}
        ok = (
            rc.get("version") == mc.get("version") and rc.get("effective_from") == mc.get("effective_from")
            and rn.get("version") == mn.get("version") and rn.get("effective_from") == mn.get("effective_from")
            and rn.get("announced") == mn.get("announced")
        )
    ck.check("B", "GET /methodology → current·next 일치", ok, f"v{cur_m}")

    # /runs
    _m, _b, rj = find_raw(raw, "runs")
    ok_latest = ok_runs = False
    if rj:
        rr = rj.get("runs") or []
        completed = [r for r in rr if r.get("status") == "completed" and r.get("scope", "national") == "national"]
        latest = completed[0] if completed else {}
        lr = data.get("latest_run") or {}
        ok_latest = (
            latest.get("week_start") == lr.get("week_start") == week_start
            and latest.get("status") == lr.get("status")
            and latest.get("completed_at") == lr.get("completed_at")
            and latest.get("questions_completed") == lr.get("questions_completed")
        )
        keys = ("id", "week_start", "scope", "status", "questions_total", "questions_completed", "started_at", "completed_at")
        ok_runs = [{k: x.get(k) for k in keys} for x in rr] == [{k: x.get(k) for k in keys} for x in (data.get("runs") or [])]
    ck.check("B", "GET /runs → 측정 주·최신 run 일치", ok_latest, str(week_start))
    ck.check("B", "GET /runs → runs 목록 일치", ok_runs, f"{len(data.get('runs') or [])}개")
    run_id = (next((r.get("id") for r in data.get("runs") or [] if r.get("week_start") == week_start and r.get("status") == "completed"), "") or "")

    # category discovery / questions
    for q in ("학습", "자격증"):
        _m, _b, rj = find_raw(raw, "categories", q=q)
        keys_found = {c.get("key") for c in (rj or {}).get("categories") or []}
        ck.check("B", f"GET /categories?q={q} → 카테고리 발견", bool(keys_found & set(categories.keys())), ", ".join(sorted(keys_found & set(categories.keys()))))

    for key, cat in categories.items():
        _m, _b, rj = find_raw(raw, f"categories/{key}/questions", limit="200")
        active = [
            {"slug": q.get("slug"), "text": q.get("text"), "status": q.get("status")}
            for q in (rj or {}).get("questions") or []
            if q.get("status") != "retired"
        ]
        ck.check("B", f"GET /categories/{key}/questions → 질문 목록", active == (cat.get("questions") or []), f"{len(active)}개 활성")

        _m, _b, rj = find_raw(raw, f"categories/{key}")
        rc = (rj or {}).get("category") or {}
        roll = (rj or {}).get("rollup") or {}
        detail_ok = (
            rc.get("name_ko") == cat.get("name_ko") and rc.get("name_en") == cat.get("name_en")
            and rc.get("parent_key") == cat.get("parent_key") and rc.get("questions") == cat.get("questions_count")
            and rc.get("brands") == cat.get("brands") and (rc.get("leaders") or []) == (cat.get("leaders") or [])
            and roll.get("weeks_measured") == cat.get("weeks_measured")
            and roll.get("latest_week") == cat.get("latest_week")
            and roll.get("methodology_version") == cat.get("methodology_version")
        )
        ck.check("B", f"GET /categories/{key} → 카테고리 정보", detail_ok, str(cat.get("name_ko")))

        _m, _b, rj = find_raw(raw, f"categories/{key}/rankings", limit="30")
        snap_r = cat.get("rankings") or {}
        ok = bool(rj) and (
            rj.get("week_start") == snap_r.get("week_start") and rj.get("previous_week") == snap_r.get("previous_week")
            and rj.get("methodology_version") == snap_r.get("methodology_version") and rj.get("total") == snap_r.get("total")
            and canon(rj.get("rankings") or []) == canon(snap_r.get("rankings") or [])
        )
        ck.check("B", f"GET /categories/{key}/rankings → rankings 일치", ok, f"{len(snap_r.get('rankings') or [])}행")

        _m, _b, rj = find_raw(raw, f"categories/{key}/matrix", limit="15")
        snap_x = cat.get("matrix") or {}
        ok = bool(rj) and (
            canon(rj.get("window")) == canon(snap_x.get("window"))
            and canon(rj.get("surfaces") or []) == canon(snap_x.get("surfaces") or [])
            and canon(rj.get("rows") or []) == canon(snap_x.get("rows") or [])
        )
        ck.check("B", f"GET /categories/{key}/matrix → matrix 일치", ok, f"{len(snap_x.get('rows') or [])}행")

        _m, _b, rj = find_raw(raw, f"categories/{key}/graph")
        snap_g = cat.get("graph") or {}
        ok = bool(rj) and (
            canon(rj.get("window")) == canon(snap_g.get("window"))
            and canon(rj.get("nodes") or []) == canon(snap_g.get("nodes") or [])
            and canon(rj.get("edges") or []) == canon(snap_g.get("edges") or [])
            and canon((rj.get("sources") or {}).get("domains") or []) == canon((snap_g.get("sources") or {}).get("domains") or [])
            and canon((rj.get("sources") or {}).get("entities") or []) == canon((snap_g.get("sources") or {}).get("entities") or [])
        )
        ck.check("B", f"GET /categories/{key}/graph → graph 일치", ok, f"edges {len(snap_g.get('edges') or [])}개")

        _m, _b, rj = find_raw(raw, f"categories/{key}/citations", limit="15", urls="2")
        snap_c = cat.get("citations") or {}
        ok = bool(rj) and all(
            canon(rj.get(k) or []) == canon(snap_c.get(k) or [])
            for k in ("weeks", "answers", "types", "domains")
        ) and rj.get("week_start") == snap_c.get("week_start")
        ck.check("B", f"GET /categories/{key}/citations → citations 일치", ok, f"types {len(snap_c.get('types') or [])}개")

    # question results / history
    for sc in scenarios:
        sid = sc.get("id")
        slug = (sc.get("question") or {}).get("slug")
        _m, _b, results_raw = find_raw(raw, f"questions/{slug}/results")
        _m, _b, history_raw = find_raw(raw, f"questions/{slug}/history", weeks="9")

        ok_resp = False
        ok_ents = False
        ok_cells = False
        ok_meta = False
        if results_raw:
            raw_resp = [slim_response(r) for r in results_raw.get("responses") or []]
            ok_resp = canon(raw_resp) == canon(sc.get("responses") or [])
            raw_ents = [{"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name")} for e in results_raw.get("entities") or []]
            ok_ents = canon(raw_ents) == canon(sc.get("entities") or [])
            enc = encode_cells(results_raw.get("cells_4w") or {}, results_raw.get("entities") or [], model_ids)
            ok_cells = canon(enc) == canon(sc.get("cells_4w") or {})
            q = results_raw.get("question") or {}
            q_snap = sc.get("question") or {}
            ok_meta = (
                q.get("id") == q_snap.get("id") and q.get("slug") == q_snap.get("slug")
                and q.get("text") == q_snap.get("text") and q.get("status") == q_snap.get("status")
                and (q.get("categories") or []) == (q_snap.get("categories") or [])
                and results_raw.get("week_start") == sc.get("week_start")
                and results_raw.get("methodology_version") == sc.get("methodology_version")
            )
        ck.check("B", f"{sid} results → responses 6곳·원문·인용 일치", ok_resp, slug)
        ck.check("B", f"{sid} results → entities 일치", ok_ents, f"{len(sc.get('entities') or [])}개")
        ck.check("B", f"{sid} results → cells_4w 인코딩 일치", ok_cells, f"{len((sc.get('cells_4w') or {}).get('cells') or [])}셀")
        ck.check("B", f"{sid} results → 질문·측정 주·방법론 일치", ok_meta, str(sc.get("week_start")))

        ok_hist_pts = ok_hist_der = False
        if history_raw:
            dh = derive_history(history_raw)
            hs = sc.get("history") or {}
            ok_hist_pts = (
                canon(dh["entities"]) == canon(hs.get("entities") or [])
                and canon(dh["models"]) == canon(hs.get("models") or [])
                and canon(dh["weeks"]) == canon(hs.get("weeks") or [])
                and canon(dh["points"]) == canon(hs.get("points") or [])
            )
            hd = hs.get("derived") or {}
            ok_hist_der = all(canon(dh["derived"].get(k)) == canon(hd.get(k)) for k in ("weeks", "panel", "weekly", "week_change", "period_change"))
        ck.check("B", f"{sid} history → 9주 points 디코드 일치", ok_hist_pts, slug)
        ck.check("B", f"{sid} history → weekly·변동 파생값 일치", ok_hist_der, f"{len((sc.get('history') or {}).get('weeks') or [])}주")

    # ---------------- C. 스냅샷 내부 ----------------
    ck.check("C", "패널 AI 5곳 이상", len(models) >= 5, f"{len(models)}곳")
    ck.check("C", "카테고리 순위 1위부터 정렬", all(
        [r.get("rank") for r in ((cat.get("rankings") or {}).get("rankings") or [])] == sorted(r.get("rank") for r in ((cat.get("rankings") or {}).get("rankings") or []))
        and (not ((cat.get("rankings") or {}).get("rankings") or []) or ((cat.get("rankings") or {}).get("rankings") or [])[0].get("rank") == 1)
        for cat in categories.values()
    ), f"{len(categories)}개 카테고리")
    ck.check("C", "카테고리 citations.types 있음", all((cat.get("citations") or {}).get("types") for cat in categories.values()), f"{len(categories)}개")
    ck.check("C", "카테고리 graph.edges 있음", all((cat.get("graph") or {}).get("edges") for cat in categories.values()), f"{len(categories)}개")

    for cid in CORE_SCENARIO_IDS:
        ck.check("C", f"핵심 시나리오 {cid} 존재", any(s.get("id") == cid for s in scenarios), cid)

    for sc in scenarios:
        sid = sc.get("id")
        q = sc.get("question") or {}
        ck.check("C", f"{sid} 질문 active·text", bool(q.get("text")) and bool(q.get("slug")) and q.get("status") != "retired", str(q.get("slug")))
        resps = sc.get("responses") or []
        ck.check("C", f"{sid} 응답 6곳 ok·원문 있음", len(resps) == len(models) and all(r.get("status") == "ok" and (r.get("response_text") or "").strip() for r in resps), f"{len(resps)}개")
        picks = (sc.get("derived") or {}).get("first_picks") or []
        ok_fp = len(picks) == len(models)
        if ok_fp:
            by_mid = {r.get("model_id"): r for r in resps}
            for p in picks:
                r = by_mid.get(p.get("model_id")) or {}
                ents = sorted([e for e in (r.get("entities") or []) if e.get("rank") is not None], key=lambda e: e["rank"])
                expected = ents[0].get("name") if r.get("status") == "ok" and ents else None
                actual = ((p.get("first") or {}).get("name")) if p.get("first") else None
                if expected != actual:
                    ok_fp = False
                    break
        ck.check("C", f"{sid} first_picks == 응답 rank 1", ok_fp, f"{len(picks)}개")
        cells = (sc.get("cells_4w") or {}).get("cells") or []
        active_ids = {m.get("model_id") for m in sc.get("models") or []}
        cm = (sc.get("cells_4w") or {}).get("models") or []
        ok_cells = bool(cells) and all(isinstance(r, list) and len(r) == 5 for r in cells) and active_ids.issubset({cm[r[1]] for r in cells if 0 <= r[1] < len(cm)})
        ck.check("C", f"{sid} cells_4w 형식·활성 모델", ok_cells, f"{len(cells)}셀")
        weekly = ((sc.get("history") or {}).get("derived") or {}).get("weekly") or []
        ck.check("C", f"{sid} 9주 이력 마지막 주 == 측정 주", bool(weekly) and weekly[-1].get("week_start") == sc.get("week_start"), str(weekly[-1].get("week_start") if weekly else None))
        last_ranking = weekly[-1].get("ranking") if weekly else None
        ok_perm = bool(last_ranking) and sorted(r.get("rank") for r in last_ranking) == list(range(1, len(last_ranking) + 1))
        ck.check("C", f"{sid} weekly 순위 1..N 순열", ok_perm, f"{len(last_ranking or [])}개")
        ok_panel = bool(last_ranking) and all(r.get("mentioned_by", 0) <= (weekly[-1].get("panel_size") or 0) for r in last_ranking)
        ck.check("C", f"{sid} mentioned_by ≤ panel_size", ok_panel, str(weekly[-1].get("panel_size") if weekly else None))
        pts = (sc.get("history") or {}).get("points") or []
        ck.check("C", f"{sid} history points 형식", bool(pts) and all(isinstance(p, list) and len(p) == 5 for p in pts), f"{len(pts)}점")

    # ---------------- D. 화면 숫자 ↔ 원본 (per scenario, 6 rows) ----------------
    verdict_inputs = {}
    for sc in scenarios:
        sid = sc.get("id")
        slug = (sc.get("question") or {}).get("slug")
        _m, _b, results_raw = find_raw(raw, f"questions/{slug}/results")
        _m, _b, history_raw = find_raw(raw, f"questions/{slug}/history", weeks="9")
        cat = categories.get(sc.get("category_key")) or {}
        active = [m.get("model_id") for m in sc.get("models") or []]
        snap_cons = consensus_from_snapshot(sc, active)
        raw_cons = consensus_from_raw(results_raw or {}, active)

        # D1 ChatGPT 1순위
        raw_first = None
        if results_raw:
            gpt = next((r for r in results_raw.get("responses") or [] if r.get("model_id") == "openai/gpt-6-luna"), None)
            if gpt:
                ents = sorted([e for e in (gpt.get("entities") or []) if e.get("rank") is not None], key=lambda e: e["rank"])
                raw_first = ents[0].get("name") if ents else None
        snap_first = next((((p.get("first") or {}).get("name")) for p in ((sc.get("derived") or {}).get("first_picks") or []) if p.get("model_id") == "openai/gpt-6-luna"), None)
        ok1 = raw_first is not None and raw_first == snap_first
        ck.check("D", f"{sid} ① ChatGPT 1순위 == 원본", ok1, f"{raw_first}")
        ck.row(sid, "D1", "① ChatGPT 1순위", f"GET /questions/{slug}/results · responses[openai/gpt-6-luna].entities[rank=1].name", str(raw_first), ok1)

        # D2 1순위 합의
        snap_counts = first_pick_counts((sc.get("derived") or {}).get("first_picks") or [], snap_cons)
        raw_picks = []
        for r in (results_raw or {}).get("responses") or []:
            if r.get("model_id") not in active:
                continue
            ents = sorted([e for e in (r.get("entities") or []) if e.get("rank") is not None], key=lambda e: e["rank"])
            raw_picks.append({"model_id": r.get("model_id"), "first": {"name": ents[0].get("name"), "id": ents[0].get("id")} if r.get("status") == "ok" and ents else None})
        raw_counts = first_pick_counts(raw_picks, raw_cons)
        top = snap_counts[0]
        r_top = next((r for r in raw_counts if r["name"] == top["name"]), None)
        ok2 = bool(r_top) and raw_counts[0]["name"] == top["name"] and r_top["count"] == top["count"]
        combined = top["count"] + first_pick_summary(snap_counts, top["name"])[1]
        ck.check("D", f"{sid} ① 1순위 합의 == 원본 집계", ok2, f"{top['name']} {top['count']}/6 (+표기 {combined - top['count']})")
        ck.row(sid, "D2", "① 1순위 합의", f"GET /questions/{slug}/results · responses[].entities[rank=1].name 집계", f"{top['name']} {top['count']}/{len(active)} (합쳐 {combined})", ok2)

        # D3 default cert 4주 언급
        cert = default_cert_for((sc.get("derived") or {}).get("first_picks") or [], snap_cons)
        raw_cert = next((r for r in raw_cons if (cert.get("id") and r["id"] == cert["id"]) or r["name"] == cert["name"]), None)
        snap_cert = next((r for r in snap_cons if (cert.get("id") and r["id"] == cert["id"]) or r["name"] == cert["name"]), None)
        ok3 = bool(raw_cert and snap_cert) and raw_cert["mentioning"] == snap_cert["mentioning"] and raw_cert["total"] == snap_cert["total"]
        ck.check("D", f"{sid} ② {cert['name']} 4주 언급 == 원본", ok3, f"{raw_cert['mentioning']}/{len(active)}곳 · {raw_cert['total']}회" if raw_cert else "none")
        ck.row(sid, "D3", f"② {cert['name']} 4주 언급", f"GET /questions/{slug}/results · cells_4w (활성 {len(active)}모델)", f"{raw_cert['mentioning']}/{len(active)}곳 · {raw_cert['total']}회" if raw_cert else "—", ok3)

        # D4 9주 추이 이번 주
        snap_weekly = ((sc.get("history") or {}).get("derived") or {}).get("weekly") or []
        raw_weekly = (derive_history(history_raw)["derived"]["weekly"] if history_raw else [])
        def week_row(weekly):
            if not weekly:
                return None
            return next((r for r in weekly[-1].get("ranking") or [] if (cert.get("id") and r.get("entity_id") == cert["id"]) or r.get("name") == cert["name"]), None)
        sw, rw = week_row(snap_weekly), week_row(raw_weekly)
        ok4 = bool(sw and rw) and sw.get("mentioned_by") == rw.get("mentioned_by") and sw.get("rank") == rw.get("rank")
        share = round((rw.get("share") or 0) * 100) if rw else 0
        ck.check("D", f"{sid} ③ 9주 추이 이번 주 == 원본", ok4, f"{share}% · {rw.get('rank')}위" if rw else "none")
        ck.row(sid, "D4", "③ 9주 추이 이번 주", f"GET /questions/{slug}/history?weeks=9 · derived.weekly[-1].ranking", f"{share}% · {rw.get('mentioned_by')}/{snap_weekly[-1].get('panel_size') if snap_weekly else 6}곳 · {rw.get('rank')}위" if rw else "—", ok4)

        # D5 이번 주 답변 인용 (B 신호)
        raw_ev = response_citation_evidence((results_raw or {}).get("responses") or [], active)
        snap_ev = response_citation_evidence(sc.get("responses") or [], active)
        ok5 = raw_ev == snap_ev
        ck.check("D", f"{sid} ② 이번 주 답변 인용 == 원본", ok5, f"{raw_ev['total']}건 중 공공·공식 {raw_ev['official']}건({raw_ev['share']}%)")
        ck.row(sid, "D5", "② 이번 주 답변 인용", f"GET /questions/{slug}/results · responses[].citations[].type", f"{raw_ev['total']}건 중 공공·공식 {raw_ev['official']}건({raw_ev['share']}%)", ok5)

        # D6 카테고리 인용 (⑥)
        raw_cat_ev = category_citation_evidence(cat, active)
        # recompute from raw category citations file directly
        _m, _b, cit_raw = find_raw(raw, f"categories/{sc.get('category_key')}/citations", limit="15", urls="2")
        raw_cat_ev2 = category_citation_evidence({"citations": cit_raw or {}}, active)
        ok6 = raw_cat_ev2 == raw_cat_ev and raw_cat_ev["total"] > 0
        ck.check("D", f"{sid} ⑥ 카테고리 4주 인용 == 원본", ok6, f"{raw_cat_ev2['total']}건 중 공공·공식 {raw_cat_ev2['official']}건({raw_cat_ev2['share']}%)")
        ck.row(sid, "D6", "⑥ 카테고리 4주 인용", f"GET /categories/{sc.get('category_key')}/citations · types[].by_model[].responses", f"{raw_cat_ev2['total']}건 중 공공·공식 {raw_cat_ev2['official']}건({raw_cat_ev2['share']}%)", ok6)

        # E. verdict inputs A·B·T (raw vs snapshot)
        fp_c, fp_v = first_pick_summary(raw_counts, cert["name"])
        a_raw = agreement_level(raw_cert, fp_c, fp_v, len(active))
        snap_fp_c, snap_fp_v = first_pick_summary(snap_counts, cert["name"])
        a_snap = agreement_level(snap_cert, snap_fp_c, snap_fp_v, len(active))
        level_raw = "good" if raw_ev["share"] >= 50 else "mid" if raw_ev["share"] >= 25 else "weak" if raw_ev["total"] else "none"
        level_snap = "good" if snap_ev["share"] >= 50 else "mid" if snap_ev["share"] >= 25 else "weak" if snap_ev["total"] else "none"
        raw_wc = (derive_history(history_raw)["derived"].get("week_change") if history_raw else [])
        t_raw_level, t_raw_sig, _ = trend_level(cert, raw_weekly, raw_wc)
        t_snap_level, t_snap_sig, _ = trend_level(cert, snap_weekly, (sc.get("history") or {}).get("derived", {}).get("week_change") or [])
        ok_a = a_raw == a_snap
        ok_b = level_raw == level_snap and raw_ev["total"] == snap_ev["total"] and raw_ev["official"] == snap_ev["official"]
        ok_t = t_raw_sig == t_snap_sig and t_raw_level == t_snap_level
        ck.check("E", f"{sid} 판정 입력 A(합의) == 원본", ok_a, f"A={a_raw} (4주 {raw_cert['mentioning'] if raw_cert else 0}/6 · 1순위 {fp_c}+{fp_v}/6)")
        ck.check("E", f"{sid} 판정 입력 B(근거) == 원본", ok_b, f"B={level_raw} ({raw_ev['official']}/{raw_ev['total']} = {raw_ev['share']}%)")
        ck.check("E", f"{sid} 판정 입력 T(추이) == 원본", ok_t, f"T={t_raw_sig} ({t_raw_level})")
        verdict_inputs[sid] = {"cert": cert["name"], "A": a_raw, "B": level_raw, "B_share": raw_ev["share"], "B_official": raw_ev["official"], "B_total": raw_ev["total"], "T": t_raw_sig, "T_level": t_raw_level}

    # ---------------- E. 무료 후보 ----------------
    for sc in scenarios:
        sid = sc.get("id")
        active = [m.get("model_id") for m in sc.get("models") or []]
        slug = (sc.get("question") or {}).get("slug")
        _m, _b, results_raw = find_raw(raw, f"questions/{slug}/results")
        snap_free = [(r["name"], r["mentioning"], r["total"]) for r in free_candidates(consensus_from_snapshot(sc, active))]
        raw_free = [(r["name"], r["mentioning"], r["total"]) for r in free_candidates(consensus_from_raw(results_raw or {}, active))]
        ck.check("E", f"{sid} 무료·국비 후보(키워드 규칙) == 원본", snap_free == raw_free, ", ".join(f"{n} {m}곳·{t}회" for n, m, t in raw_free) or "후보 0개")

    # ---------------- report ----------------
    now_kst = dt.datetime.now(tz=KST).strftime("%Y-%m-%d %H:%M KST")
    passed, total = ck.passed(), ck.total()
    failed = [x for x in ck.items if not x["ok"]]
    lines = []
    lines.append(f"AI 자격증 상담소 — 스냅샷 검증 보고서  (verify_snapshot.py 2.0 · {now_kst})")
    lines.append(f"대상: {snapshot_path} · sha256 {snapshot_sha} · {len(snapshot_bytes):,} bytes")
    lines.append(f"측정 주 {data.get('week_label')} ({week_start}) · 방법론 v{cur_m} · run {run_id or '—'}")
    lines.append(f"원본 응답: {os.path.relpath(raw_dir)} — {len(raw)}개 파일 · provenance ETag·SHA-256 기록")
    lines.append(f"RESULT: {passed}/{total} checks passed")
    lines.append("")
    lines.append("[그룹별]")
    gc = ck.group_counts()
    for g, label in GROUPS.items():
        lines.append(f"  {label:<18} {gc[g]['passed']}/{gc[g]['total']}")
    lines.append("")
    lines.append("[화면 숫자 대조]  — 원본 API 응답에서 다시 계산해 화면 숫자와 비교")
    for r in ck.rows:
        lines.append(f"  {r['sid']:<8} {r['label']:<3} {r['screen']:<26} = {r['raw_value']:<46} ← {r['source']}  {'OK' if r['ok'] else 'FAIL'}")
    lines.append("")
    lines.append("[원본 응답 파일]  — data/raw/" + str(week_start) + "/")
    for meta, body, _parsed in raw:
        lines.append(
            f"  {meta.get('seq'):02d}  {meta.get('file')}  GET {meta.get('path')}?{meta.get('query')}  HTTP {meta.get('status')}  "
            f"sha256 {str(meta.get('sha256'))[:16]}…  {meta.get('bytes')}B  ETag {meta.get('etag')}"
        )
    lines.append("")
    lines.append("[판정 입력 재계산 · 기본 자격증]")
    for sid, v in verdict_inputs.items():
        lines.append(f"  {sid:<8} {v['cert']}  A={v['A']} (합의) · B={v['B']} (이번 주 답변 인용 {v['B_official']}/{v['B_total']} = {v['B_share']}%) · T={v['T']} ({v['T_level']})")
    if failed:
        lines.append("")
        lines.append("[실패 항목]")
        for x in failed:
            lines.append(f"  - [{x['group']}] {x['name']} — {x['detail']}")
    lines.append("")
    report_text = "\n".join(lines)

    # write report + verification.js summary
    os.makedirs(os.path.dirname(os.path.abspath(report_path)), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write(report_text)
    js_path = os.path.join(os.path.dirname(os.path.abspath(report_path)), "verification.js")
    summary = {
        "passed": passed,
        "total": total,
        "checked_at": dt.datetime.now(tz=dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "snapshot_sha256": snapshot_sha,
        "snapshot_bytes": len(snapshot_bytes),
        "week_start": week_start,
        "raw_files": len(raw),
        "groups": gc,
    }
    with open(js_path, "w", encoding="utf-8") as fh:
        fh.write("window.__GENRANK_VERIFICATION__=" + json.dumps(summary, ensure_ascii=False, separators=(",", ":")) + ";\n")
    return passed, total, failed, report_path, js_path, summary


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Verify a GenRank weekly snapshot against raw API responses.")
    parser.add_argument("snapshot", help="path to data/week-latest.json")
    parser.add_argument("--raw-dir", default=None, help="raw responses dir (default: <snapshot dir>/raw/<week_start>)")
    parser.add_argument("--report", default=None, help="report path (default: <snapshot dir>/verification.txt)")
    args = parser.parse_args(argv)

    week_start = None
    try:
        with open(args.snapshot, encoding="utf-8") as fh:
            week_start = json.load(fh).get("week_start")
    except Exception as exc:
        print(f"snapshot verification FAILED: cannot read {args.snapshot}: {exc}", file=sys.stderr)
        return 1
    base_dir = os.path.dirname(os.path.abspath(args.snapshot))
    raw_dir = args.raw_dir or os.path.join(base_dir, "raw", str(week_start))
    report_path = args.report or os.path.join(base_dir, "verification.txt")

    passed, total, failed, report_path, js_path, summary = run_checks(args.snapshot, raw_dir, report_path)
    if failed:
        print(f"snapshot verification FAILED: {passed}/{total} checks passed (report: {report_path})", file=sys.stderr)
        for x in failed[:30]:
            print(f"  - [{x['group']}] {x['name']} — {x['detail']}", file=sys.stderr)
        return 1
    data = json.loads(open(args.snapshot, encoding="utf-8").read())
    print(
        f"snapshot ok: week {data['week_label']} ({data['week_start']}), "
        f"{len(data['scenarios'])} scenarios, {len(data['categories'])} categories, "
        f"{len(data['models'])} AI surfaces — {passed}/{total} checks passed "
        f"(report: {os.path.relpath(report_path)}, raw: {os.path.relpath(raw_dir)})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
