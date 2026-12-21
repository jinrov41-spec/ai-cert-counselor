#!/usr/bin/env python3
"""AI 자격증 상담소 — GenRank.com API v2 weekly snapshot collector.

What it does
------------
Calls a small, fixed set of public GenRank.com API v2 endpoints (language=ko)
with the GENRANK_API_KEY repository secret and writes one editorial snapshot:

    data/week-{week_start}.json   (the edition)
    data/week-latest.json         (same snapshot; fetched in the background)
    data/week-{week_start}.js     (same snapshot as `window.__GENRANK_SNAPSHOT__ = ...`)
    data/week-latest.js           (same snapshot; loaded synchronously so the site paints at 0 ms)

Rules kept by this script
-------------------------
* Only GET requests to https://www.genrank.com/api/v2 (no page scraping).
* The API key is read from the environment and never written, printed or hashed
  into the output.
* Requests are spaced out (default 2.1 s) so a run stays under the 30 req/min
  development-track limit; HTTP 429 / 503 are retried after Retry-After.
* If any core call still fails, the script exits non-zero without touching the
  previous snapshot files, so the published site keeps the last good week.

Usage
-----
    GENRANK_API_KEY=... python3 scripts/fetch_genrank.py --out-dir data
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

API_BASE = "https://www.genrank.com/api/v2"
USER_AGENT = "ai-cert-counselor/1.0 (+https://github.com/jinrov41-spec/ai-cert-counselor)"
KST = dt.timezone(dt.timedelta(hours=9))

# Category keys are re-discovered on every run through /categories?q=... so a
# renamed key does not silently break the snapshot. The fallback key is used
# only if the search returns nothing.
CATEGORY_DISCOVERY = [
    ("activities-learning", "학습"),
    ("services-education-certification", "자격증"),
]

# The three core situation cards plus one extended question that the same
# learning/certification categories answer ("학원·인강은 어디가 좋아?").
SCENARIOS = [
    {
        "id": "office",
        "group": "core",
        "number": "01",
        "label": "직장인",
        "eyebrow": "직장인 · 승진·이직 준비",
        "headline": "승진·이직 앞두고 무슨 자격증을 따야 하나",
        "keywords": ["직장인"],
        "slug_hint": "learning-best-general",
        "category_key": "activities-learning",
    },
    {
        "id": "coding",
        "group": "core",
        "number": "02",
        "label": "코딩 입문",
        "eyebrow": "코딩 처음 · 언어 선택",
        "headline": "처음 배우는 코딩, 어떤 언어부터",
        "keywords": ["코딩", "언어"],
        "slug_hint": "learning-choose-general",
        "category_key": "activities-learning",
    },
    {
        "id": "senior",
        "group": "core",
        "number": "03",
        "label": "중장년 재취업",
        "eyebrow": "중장년 · 재취업 준비",
        "headline": "재취업에 도움 되는 자격증은 뭔가",
        "keywords": ["중장년", "재취업"],
        "slug_hint": "learning-best-general-2",
        "category_key": "activities-learning",
    },
    {
        "id": "academy",
        "group": "extended",
        "number": "04",
        "label": "학원·인강",
        "eyebrow": "확장 질문 · 학원·인강 선택",
        "headline": "자격증 학원이나 인강, 어디가 좋아",
        "keywords": ["학원", "인강"],
        "slug_hint": "education-best-general-3",
        "category_key": "services-education-certification",
    },
]


class ApiError(RuntimeError):
    """A GenRank API call failed after retries."""


class GenRankClient:
    """Tiny GET client with spacing, Retry-After handling and quota tracking."""

    def __init__(self, key: str, min_interval: float = 2.1, max_attempts: int = 4):
        if not key:
            raise ValueError("GENRANK_API_KEY is empty")
        self._key = key
        self._min_interval = max(0.5, float(min_interval))
        self._max_attempts = max(1, int(max_attempts))
        self._last_call = 0.0
        self.requests = 0
        self.quota = {"day_remaining": None, "day_limit": None, "month_remaining": None, "month_limit": None}
        self.errors = []
        # Successful GET responses kept verbatim (body bytes + ETag) for data/raw/.
        # The Authorization header (API key) is never stored here.
        self.captures = []

    def _pace(self) -> None:
        wait = self._last_call + self._min_interval - time.monotonic()
        if wait > 0:
            time.sleep(wait)

    def get(self, path: str, **params):
        query = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        url = f"{API_BASE}/{path.lstrip('/')}" + (f"?{query}" if query else "")
        last_err = None
        for attempt in range(1, self._max_attempts + 1):
            self._pace()
            req = urllib.request.Request(
                url,
                headers={
                    "Authorization": f"Bearer {self._key}",
                    "Accept": "application/json",
                    "User-Agent": USER_AGENT,
                },
            )
            try:
                self._last_call = time.monotonic()
                self.requests += 1
                with urllib.request.urlopen(req, timeout=45) as res:
                    body = res.read()
                    self._read_headers(res.headers)
                    headers = {k.lower(): v for k, v in res.headers.items()}
                    status = getattr(res, "status", None) or res.getcode() or 200
                    payload = json.loads(body.decode("utf-8"))
                    self.captures.append(
                        {
                            "path": path.strip("/"),
                            "query": query,
                            "url": url,
                            "status": int(status),
                            "etag": headers.get("etag"),
                            "last_modified": headers.get("last-modified"),
                            "content_type": headers.get("content-type"),
                            "fetched_at": utc_now_iso(),
                            "body": body,
                        }
                    )
                    return payload
            except urllib.error.HTTPError as err:
                self._last_call = time.monotonic()
                self.requests += 1
                self._read_headers(err.headers)
                body = b""
                try:
                    body = err.read()
                except Exception:  # pragma: no cover - defensive
                    pass
                retry_after = None
                try:
                    payload = json.loads(body.decode("utf-8"))
                    retry_after = payload.get("retry_after_seconds")
                except Exception:
                    payload = None
                if err.code in (429, 500, 502, 503, 504) and attempt < self._max_attempts:
                    if retry_after is None:
                        hdr = (err.headers or {}).get("Retry-After")
                        try:
                            retry_after = int(hdr) if hdr else None
                        except ValueError:
                            retry_after = None
                    wait = min(max(float(retry_after or 2 ** attempt), 1.0), 65.0)
                    last_err = f"{path}: HTTP {err.code} (retry in {wait:.0f}s)"
                    print(f"  ! {last_err}", file=sys.stderr)
                    time.sleep(wait)
                    continue
                code = ""
                if isinstance(payload, dict):
                    code = str(payload.get("code") or "")
                last_err = f"{path}: HTTP {err.code} {code}".strip()
                break
            except urllib.error.URLError as err:
                last_err = f"{path}: network error {err.reason}"
                if attempt < self._max_attempts:
                    time.sleep(2 ** attempt)
                    continue
                break
        self.errors.append(last_err or f"{path}: unknown error")
        raise ApiError(last_err or f"{path}: unknown error")

    def _read_headers(self, headers) -> None:
        if not headers:
            return
        def _int(name):
            try:
                return int(headers.get(name))
            except (TypeError, ValueError):
                return None
        day = _int("X-Quota-Remaining")
        month = _int("X-Quota-Month-Remaining")
        if day is not None:
            self.quota["day_remaining"] = day
            self.quota["day_limit"] = _int("X-Quota-Limit")
        if month is not None:
            self.quota["month_remaining"] = month
            self.quota["month_limit"] = _int("X-Quota-Month-Limit")


# --------------------------------------------------------------------------
# Shaping helpers
# --------------------------------------------------------------------------

def week_label(week_start: str) -> str:
    """GenRank week -> '2026-52' style label (ISO week of the Saturday that closes it)."""
    d = dt.date.fromisoformat(week_start)
    iso = (d + dt.timedelta(days=6)).isocalendar()
    return f"{iso.year}-{iso.week:02d}"


def kst_now() -> dt.datetime:
    return dt.datetime.now(tz=KST)


def utc_now_iso() -> str:
    return dt.datetime.now(tz=dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def raw_response_filename(seq: int, capture: dict) -> str:
    """Deterministic, readable file name for one raw API response.

    e.g. 19_questions__learning-best-general__results.json
         04_categories__q-학습.json
    """
    slug = capture["path"].replace("/", "__")
    tags = []
    for pair in (capture.get("query") or "").split("&"):
        key, _, value = pair.partition("=")
        if not key or key == "language":
            continue
        value = urllib.parse.unquote_plus(value)
        value = re.sub(r"[^0-9A-Za-z가-힣._-]+", "-", value).strip("-")[:24]
        tags.append(f"{key}-{value}" if value else key)
    suffix = ("__" + "__".join(tags)) if tags else ""
    return f"{seq:02d}_{slug}{suffix}.json"


def write_raw_responses(out_dir: str, snapshot: dict, captures: list) -> dict:
    """L1 — save every API response body verbatim under data/raw/{week_start}/.

    The API key lives only in the request header and is never written. Each file's
    ETag, byte size and SHA-256 are recorded in snapshot['provenance'] so the
    verification script can re-hash the files and the site can link to them.
    """
    week = snapshot["week_start"]
    raw_dir = os.path.join(out_dir, "raw", week)
    os.makedirs(raw_dir, exist_ok=True)
    requests_meta = []
    keep = set()
    for seq, cap in enumerate(captures, 1):
        filename = raw_response_filename(seq, cap)
        keep.add(filename)
        full = os.path.join(raw_dir, filename)
        fd, tmp_path = tempfile.mkstemp(prefix=".tmp-", suffix=".json", dir=raw_dir)
        try:
            with os.fdopen(fd, "wb") as fh:
                fh.write(cap["body"])
            os.chmod(tmp_path, 0o644)
            os.replace(tmp_path, full)
        except Exception:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise
        requests_meta.append(
            {
                "seq": seq,
                "file": filename,
                "method": "GET",
                "path": "/" + cap["path"],
                "query": cap["query"],
                "url": cap["url"],
                "status": cap["status"],
                "etag": cap.get("etag"),
                "content_type": cap.get("content_type"),
                "bytes": len(cap["body"]),
                "sha256": hashlib.sha256(cap["body"]).hexdigest(),
                "fetched_at": cap["fetched_at"],
            }
        )
    # keep only this run's responses (a retried request is not saved)
    for name in os.listdir(raw_dir):
        if name.endswith(".json") and name not in keep:
            os.remove(os.path.join(raw_dir, name))
    provenance = {
        "raw_dir": f"raw/{week}",
        "captured_at": utc_now_iso(),
        "note": "GenRank API v2 응답 원문 그대로 · Authorization 헤더(API 키)는 저장하지 않음 · ETag·SHA-256 기록",
        "response_count": len(requests_meta),
        "requests": requests_meta,
    }
    snapshot["provenance"] = provenance
    return provenance


def pick_question(questions, spec):
    """Choose the active question for a scenario, following retired -> replaced_by."""
    by_slug = {q.get("slug"): q for q in questions if q.get("slug")}
    hint = spec["slug_hint"]
    seen = set()
    while hint in by_slug and by_slug[hint].get("status") == "retired" and hint not in seen:
        seen.add(hint)
        hint = by_slug[hint].get("replaced_by") or ""
    if hint in by_slug and by_slug[hint].get("status") != "retired":
        return by_slug[hint], "slug"
    best, best_score = None, 0
    for q in questions:
        if q.get("status") == "retired":
            continue
        text = q.get("text") or ""
        score = sum(1 for k in spec["keywords"] if k in text)
        if score > best_score:
            best, best_score = q, score
    if best is not None:
        return best, "keywords"
    return None, "missing"


def slim_response(resp: dict) -> dict:
    return {
        "model_id": resp.get("model_id"),
        "measured_at": resp.get("measured_at"),
        "week_start": resp.get("week_start"),
        "route": resp.get("route"),
        "status": resp.get("status"),
        "response_text": resp.get("response_text") or "",
        "entities": [
            {"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name"), "rank": e.get("rank")}
            for e in (resp.get("entities") or [])
        ],
        "citations": [
            {"url": c.get("url"), "domain": c.get("domain"), "title": c.get("title"), "type": c.get("type")}
            for c in (resp.get("citations") or [])
        ],
    }


def derive_first_picks(models_order, responses):
    by_model = {r.get("model_id"): r for r in responses if r.get("model_id")}
    picks = []
    for mid in models_order:
        r = by_model.get(mid)
        ents = []
        if r:
            ents = sorted(
                (e for e in (r.get("entities") or []) if e.get("rank") is not None),
                key=lambda e: e["rank"],
            )
        top = [
            {"rank": e["rank"], "name": e.get("name"), "slug": e.get("slug"), "id": e.get("id")}
            for e in ents[:8]
        ]
        citations = r.get("citations") or [] if r else []
        domains = []
        for c in citations:
            d = c.get("domain")
            if d and d not in domains:
                domains.append(d)
        picks.append(
            {
                "model_id": mid,
                "status": r.get("status") if r else "missing",
                "measured_at": r.get("measured_at") if r else None,
                "first": top[0] if top else None,
                "top": top,
                "citation_domains": domains,
            }
        )
    return picks


def encode_cells(cells_4w, entities, models_order):
    """Compact cells_4w: one [entityIdx, modelIdx, mentions, trials, mean_rank] row per cell."""
    ent_index = {e.get("id"): i for i, e in enumerate(entities or [])}
    model_ids = list(models_order)
    for c in (cells_4w or {}).get("cells", []):
        mid = c.get("model_id")
        if mid and mid not in model_ids:
            model_ids.append(mid)
    mod_index = {m: i for i, m in enumerate(model_ids)}
    rows = []
    for c in (cells_4w or {}).get("cells", []):
        ei = ent_index.get(c.get("entity_id"))
        mi = mod_index.get(c.get("model_id"))
        if ei is None or mi is None:
            continue
        rows.append(
            [
                ei,
                mi,
                int(c.get("mentions") or 0),
                int(c.get("trials") or 0),
                c.get("mean_rank"),
            ]
        )
    return {
        "from_week": (cells_4w or {}).get("from_week"),
        "to_week": (cells_4w or {}).get("to_week"),
        "models": model_ids,
        "cells": rows,
    }


def derive_history(hist):
    raw_points = hist.get("points") or []
    entities = [
        {"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name")}
        for e in (hist.get("entities") or [])
    ]
    names = {e["id"]: e["name"] for e in entities}
    weeks = sorted({p.get("week_start") for p in raw_points if p.get("week_start")})
    week_index = {w: i for i, w in enumerate(weeks)}
    ent_index = {e["id"]: i for i, e in enumerate(entities)}
    models = []
    panel = {w: [] for w in weeks}
    agg = {}
    points = []
    for p in raw_points:
        w = p.get("week_start")
        eid = p.get("entity_id")
        mid = p.get("model_id")
        if not w or not eid or eid not in ent_index:
            continue
        mentioned = bool(p.get("mentioned"))
        rank = p.get("rank")
        if mid and mid not in models:
            models.append(mid)
        if mid and mid not in panel[w]:
            panel[w].append(mid)
        points.append([week_index[w], ent_index[eid], models.index(mid) if mid else -1, 1 if mentioned else 0, rank])
        cur = agg.setdefault((w, eid), {"mentioned_by": 0, "ranks": []})
        if mentioned:
            cur["mentioned_by"] += 1
        if rank is not None:
            cur["ranks"].append(rank)
    weekly = []
    for w in weeks:
        size = len(panel[w]) or None
        rows = []
        for e in entities:
            cur = agg.get((w, e["id"])) or {"mentioned_by": 0, "ranks": []}
            ranks = cur["ranks"]
            rows.append(
                {
                    "entity_id": e["id"],
                    "name": names.get(e["id"], e["id"]),
                    "mentioned_by": cur["mentioned_by"],
                    "share": round(cur["mentioned_by"] / size, 4) if size else 0.0,
                    "avg_rank": round(sum(ranks) / len(ranks), 2) if ranks else None,
                }
            )
        rows.sort(
            key=lambda r: (
                -r["mentioned_by"],
                r["avg_rank"] if r["avg_rank"] is not None else 99.0,
                r["name"],
            )
        )
        for i, r in enumerate(rows):
            r["rank"] = i + 1
        weekly.append({"week_start": w, "panel_size": size, "ranking": rows})

    def _movement(base_week, target_week):
        if not base_week or not target_week:
            return []
        base = {r["entity_id"]: r for r in base_week["ranking"]}
        out = []
        for r in target_week["ranking"]:
            b = base.get(r["entity_id"])
            if not b:
                continue
            out.append(
                {
                    "entity_id": r["entity_id"],
                    "name": r["name"],
                    "rank": r["rank"],
                    "base_rank": b["rank"],
                    "delta": b["rank"] - r["rank"],
                    "mentioned_by": r["mentioned_by"],
                    "base_mentioned_by": b["mentioned_by"],
                }
            )
        return out

    current = weekly[-1] if weekly else None
    prev = weekly[-2] if len(weekly) > 1 else None
    first = weekly[0] if weekly else None
    derived = {
        "weeks": weeks,
        "panel": panel,
        "weekly": weekly,
        "week_change": _movement(prev, current),
        "period_change": _movement(first, current),
    }
    return {"entities": entities, "models": models, "weeks": weeks, "points": points, "derived": derived}


def shape_category(client: GenRankClient, key: str, questions_meta: dict) -> dict:
    detail = client.get(f"categories/{key}", language="ko")
    rankings = client.get(f"categories/{key}/rankings", language="ko", limit=30)
    matrix = client.get(f"categories/{key}/matrix", language="ko", limit=15)
    graph = client.get(f"categories/{key}/graph", language="ko")
    citations = client.get(f"categories/{key}/citations", language="ko", limit=15, urls=2)

    cat = detail.get("category") or {}
    return {
        "key": key,
        "name_ko": cat.get("name_ko"),
        "name_en": cat.get("name_en"),
        "parent_key": cat.get("parent_key"),
        "questions_count": cat.get("questions"),
        "brands": cat.get("brands"),
        "leaders": cat.get("leaders") or [],
        "weeks_measured": (detail.get("rollup") or {}).get("weeks_measured"),
        "latest_week": (detail.get("rollup") or {}).get("latest_week"),
        "methodology_version": (detail.get("rollup") or {}).get("methodology_version"),
        "questions": questions_meta,
        "rankings": {
            "week_start": rankings.get("week_start"),
            "previous_week": rankings.get("previous_week"),
            "methodology_version": rankings.get("methodology_version"),
            "total": rankings.get("total"),
            "rankings": rankings.get("rankings") or [],
        },
        "matrix": {
            "window": matrix.get("window"),
            "surfaces": matrix.get("surfaces") or [],
            "rows": matrix.get("rows") or [],
        },
        "graph": {
            "window": graph.get("window"),
            "nodes": graph.get("nodes") or [],
            "edges": graph.get("edges") or [],
            "sources": {
                "domains": (graph.get("sources") or {}).get("domains") or [],
                "entities": (graph.get("sources") or {}).get("entities") or [],
            },
        },
        "citations": {
            "week_start": citations.get("week_start"),
            "weeks": citations.get("weeks") or [],
            "answers": citations.get("answers") or [],
            "types": citations.get("types") or [],
            "domains": citations.get("domains") or [],
        },
    }


def write_json_atomic(path: str, payload) -> None:
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".tmp-", suffix=".json", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
            fh.write("\n")
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def stage_index_in_actions(index_path: str) -> bool:
    """Stage index.html for the weekly CI commit.

    refresh.yml runs `git add data/` only, so when this script runs inside GitHub
    Actions and index.html was rewritten, stage it here as well; the workflow's
    `git diff --cached --quiet` check and commit then include it with the snapshot.
    """
    if os.environ.get("GITHUB_ACTIONS") != "true":
        return False
    try:
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        rel = os.path.relpath(os.path.abspath(index_path), root)
        res = subprocess.run(["git", "-C", root, "add", "--", rel], capture_output=True, text=True, check=False)
        return res.returncode == 0
    except Exception:
        return False


def write_text_atomic(path: str, text: str) -> None:
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".tmp-", suffix=".html", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def index_static_texts(snapshot: dict) -> dict:
    """Static (no-JS) texts for index.html, matching what app.js hydrateStatic() writes."""
    label = snapshot.get("week_label") or ""
    week = snapshot.get("week_start") or ""
    methodology = snapshot.get("methodology") or {}
    mv = ((methodology.get("current") or {}).get("version")) or ""
    return {
        "week_phrase": f"측정 주 {label} ({week})",
        "week_short": f"측정 주 {label} · 출처: GenRank.com",
        "issue_week": f"측정 주 {label} ({week}) · 출처: GenRank.com",
        "issue_top": f"제 {label}호 · 출처: GenRank.com",
        "methodology": f"방법론 v{mv} · 서버·로그인·개인정보 수집 없음." if mv else None,
    }


def update_index_static(index_path: str, snapshot: dict) -> bool:
    """Bake the current measurement week into index.html raw HTML.

    A crawler that does not run JavaScript reads the initial HTML only, so the
    placeholders there must carry the real measurement week (not an em dash).
    Returns True when the file changed.
    """
    if not os.path.isfile(index_path):
        return False
    with open(index_path, "r", encoding="utf-8") as fh:
        html = fh.read()
    texts = index_static_texts(snapshot)
    if not snapshot.get("week_label") or not snapshot.get("week_start"):
        return False
    new = re.sub(r"측정 주 \d{4}-\d{2} \(\d{4}-\d{2}-\d{2}\)", texts["week_phrase"], html)
    new = re.sub(r"측정 주 \d{4}-\d{2} · 출처: GenRank\.com", texts["week_short"], new)
    new = re.sub(
        r'<span id="issue-week">[^<]*</span>',
        f'<span id="issue-week">{texts["issue_week"]}</span>',
        new,
        count=1,
    )
    new = re.sub(
        r'(<p class="issue-line" id="issue-top">)[^<]*(</p>)',
        lambda m: m.group(1) + texts["issue_top"] + m.group(2),
        new,
        count=1,
    )
    if texts["methodology"]:
        new = re.sub(
            r'(<p class="footer-fine" id="footer-fine">)방법론 v[0-9.]+ · 서버·로그인·개인정보 수집 없음\.(</p>)',
            lambda m: m.group(1) + texts["methodology"] + m.group(2),
            new,
            count=1,
        )
    if new == html:
        return False
    write_text_atomic(index_path, new)
    return True


def write_snapshot_js_atomic(path: str, payload) -> None:
    """Write the same snapshot as a plain JS file: window.__GENRANK_SNAPSHOT__ = {...};"""
    directory = os.path.dirname(path) or "."
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".tmp-", suffix=".js", dir=directory)
    try:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        # U+2028/U+2029 are line terminators in JS source; escape them so old engines parse fine.
        body = body.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write("window.__GENRANK_SNAPSHOT__=")
            fh.write(body)
            fh.write(";\n")
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


# --------------------------------------------------------------------------
# Snapshot
# --------------------------------------------------------------------------

def build_snapshot(client: GenRankClient, weeks: int) -> dict:
    model_res = client.get("models", language="ko")
    models = [
        {
            "model_id": m.get("model_id"),
            "name": m.get("name"),
            "provider": m.get("provider"),
            "weight": m.get("weight"),
            "web_search": m.get("web_search"),
            "collection": m.get("collection"),
            "effective_from": m.get("effective_from"),
        }
        for m in (model_res.get("models") or [])
    ]
    models_order = [m["model_id"] for m in models]
    methodology_res = client.get("methodology", language="ko")
    runs_res = client.get("runs", language="ko", weeks=4)
    runs = runs_res.get("runs") or []
    completed = [r for r in runs if r.get("status") == "completed" and r.get("scope", "national") == "national"]
    if not completed:
        raise ApiError("no completed national run in /runs")
    latest_run = completed[0]
    week_start = latest_run.get("week_start")
    if not anchor_week_ok(week_start):
        raise ApiError(f"unexpected week_start in /runs: {week_start!r}")

    # Discover category keys and their active question lists.
    questions_by_category = {}
    category_keys = {}
    for fallback_key, term in CATEGORY_DISCOVERY:
        found_key = None
        search = client.get("categories", language="ko", q=term)
        for c in search.get("categories") or []:
            if c.get("key") == fallback_key:
                found_key = c.get("key")
                break
        key = found_key or fallback_key
        category_keys[fallback_key] = key
        qres = client.get(f"categories/{key}/questions", language="ko", limit=200)
        questions_by_category[fallback_key] = qres.get("questions") or []

    # Match scenarios to live questions.
    matched = []
    for spec in SCENARIOS:
        pool_key = spec["category_key"]
        pool = questions_by_category.get(pool_key, [])
        question, how = pick_question(pool, spec)
        slug = question.get("slug") if question else spec["slug_hint"]
        matched.append((spec, question, slug, how))

    # Categories (rankings / matrix / graph / citations).
    categories = {}
    for pool_key, key in category_keys.items():
        cat_questions = [
            {"slug": q.get("slug"), "text": q.get("text"), "status": q.get("status")}
            for q in questions_by_category.get(pool_key, [])
            if q.get("status") != "retired"
        ]
        categories[key] = shape_category(client, key, cat_questions)

    # Per-question results + 9-week history.
    scenarios = []
    for spec, question_meta, slug, how in matched:
        results = client.get(f"questions/{slug}/results", language="ko")
        history = client.get(f"questions/{slug}/history", language="ko", weeks=weeks)
        q = results.get("question") or {}
        responses = [slim_response(r) for r in (results.get("responses") or [])]
        entities = [
            {"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name")}
            for e in (results.get("entities") or [])
        ]
        cells_4w = results.get("cells_4w") or {}
        history_shaped = derive_history(history)
        scenario = {
            "id": spec["id"],
            "group": spec["group"],
            "number": spec["number"],
            "label": spec["label"],
            "eyebrow": spec["eyebrow"],
            "headline": spec["headline"],
            "category_key": category_keys.get(spec["category_key"], spec["category_key"]),
            "matched_by": how,
            "question": {
                "id": q.get("id"),
                "slug": q.get("slug") or slug,
                "text": q.get("text"),
                "status": q.get("status"),
                "intent": q.get("intent"),
                "categories": q.get("categories") or [],
            },
            "week_start": results.get("week_start"),
            "methodology_version": results.get("methodology_version"),
            "models": [
                {"model_id": m.get("model_id"), "name": m.get("name"), "provider": m.get("provider"), "weight": m.get("weight")}
                for m in (results.get("models") or [])
            ],
            "responses": responses,
            "entities": entities,
            "cells_4w": encode_cells(cells_4w, entities, models_order),
            "history": {
                "entities": history_shaped["entities"],
                "models": history_shaped["models"],
                "weeks": history_shaped["weeks"],
                "points": history_shaped["points"],
                "derived": history_shaped["derived"],
            },
            "derived": {
                "first_picks": derive_first_picks(models_order, responses),
            },
        }
        scenarios.append(scenario)

    q_current = (methodology_res.get("current") or {})
    q_next = methodology_res.get("next") or {}
    snapshot = {
        "schema": 1,
        "source": {
            "name": "GenRank.com",
            "attribution": "출처: GenRank.com",
            "api_base": API_BASE,
            "api_version": (model_res.get("meta") or {}).get("api_version") or "v2",
        },
        "week_start": week_start,
        "week_label": week_label(week_start),
        "generated_at": dt.datetime.now(tz=dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "methodology": {
            "current": {"version": q_current.get("version"), "effective_from": q_current.get("effective_from")},
            "next": {
                "version": q_next.get("version"),
                "effective_from": q_next.get("effective_from"),
                "announced": q_next.get("announced"),
            },
        },
        "runs": [
            {
                "id": r.get("id"),
                "week_start": r.get("week_start"),
                "scope": r.get("scope"),
                "status": r.get("status"),
                "questions_total": r.get("questions_total"),
                "questions_completed": r.get("questions_completed"),
                "started_at": r.get("started_at"),
                "completed_at": r.get("completed_at"),
            }
            for r in runs
        ],
        "latest_run": {
            "week_start": latest_run.get("week_start"),
            "status": latest_run.get("status"),
            "questions_total": latest_run.get("questions_total"),
            "questions_completed": latest_run.get("questions_completed"),
            "completed_at": latest_run.get("completed_at"),
        },
        "models": models,
        "categories": categories,
        "scenarios": scenarios,
    }
    return snapshot


def anchor_week_ok(week_start) -> bool:
    try:
        d = dt.date.fromisoformat(week_start)
    except (TypeError, ValueError):
        return False
    return d.weekday() == 6  # GenRank weeks start on Sunday


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Fetch a GenRank API v2 weekly snapshot.")
    parser.add_argument("--out-dir", default="data")
    parser.add_argument("--weeks", type=int, default=9)
    parser.add_argument("--min-interval", type=float, default=2.1, help="seconds between requests")
    parser.add_argument("--index-html", default=None, help="index.html to refresh static measurement-week texts (default: <out-dir>/../index.html)")
    args = parser.parse_args(argv)

    key = (os.environ.get("GENRANK_API_KEY") or "").strip()
    if not key:
        print("error: GENRANK_API_KEY is not set (use the repository secret or .env)", file=sys.stderr)
        return 2

    now_kst = kst_now()
    if now_kst.weekday() == 6:
        print(
            "note: today is Sunday (KST). Development-track keys fall back to 100 requests/day on Sundays; "
            "the weekly schedule intentionally runs on Monday morning KST.",
            file=sys.stderr,
        )

    client = GenRankClient(key, min_interval=args.min_interval)
    try:
        snapshot = build_snapshot(client, weeks=args.weeks)
    except ApiError as err:
        print(f"error: {err} — previous snapshot kept, nothing written", file=sys.stderr)
        return 1

    snapshot["api_usage"] = {
        "requests": client.requests,
        "quota_day_remaining": client.quota.get("day_remaining"),
        "quota_day_limit": client.quota.get("day_limit"),
        "quota_month_remaining": client.quota.get("month_remaining"),
        "quota_month_limit": client.quota.get("month_limit"),
    }

    out_dir = args.out_dir
    provenance = write_raw_responses(out_dir, snapshot, client.captures)
    week_file = os.path.join(out_dir, f"week-{snapshot['week_start']}.json")
    latest_file = os.path.join(out_dir, "week-latest.json")
    week_js_file = os.path.join(out_dir, f"week-{snapshot['week_start']}.js")
    latest_js_file = os.path.join(out_dir, "week-latest.js")
    write_json_atomic(week_file, snapshot)
    write_json_atomic(latest_file, snapshot)
    write_snapshot_js_atomic(week_js_file, snapshot)
    write_snapshot_js_atomic(latest_js_file, snapshot)
    index_path = args.index_html or os.path.join(os.path.dirname(os.path.abspath(out_dir)), "index.html")
    index_changed = update_index_static(index_path, snapshot)
    index_staged = stage_index_in_actions(index_path) if index_changed else False

    print(
        f"snapshot ok: week {snapshot['week_label']} ({snapshot['week_start']}), "
        f"{len(snapshot['scenarios'])} scenarios, {client.requests} requests, "
        f"day left {client.quota.get('day_remaining')}, month left {client.quota.get('month_remaining')}"
    )
    for sc in snapshot["scenarios"]:
        q = sc["question"]
        print(f"  - {sc['id']}: {q.get('slug')} ({sc.get('matched_by')}) · {q.get('text')}")
    print(f"wrote {week_file} and {latest_file} (plus week-latest.js)")
    print(f"wrote {provenance['response_count']} raw API responses under {os.path.join(out_dir, 'raw', snapshot['week_start'])}/ (ETag·sha256 in provenance)")
    print(f"index.html static measurement week {'updated' if index_changed else 'already current'} ({index_path})" + (" — staged for the weekly commit" if index_staged else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
