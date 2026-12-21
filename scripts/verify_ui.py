#!/usr/bin/env python3
"""AI 자격증 상담소 — Playwright UI verification report.

Runs a real Chromium browser (Playwright) against the deployed page and writes a
plain-text report that a reviewer can read without running anything:

    python3 scripts/verify_ui.py https://jinrov41-spec.github.io/ai-cert-counselor/ \
        --out data/ui-verification.txt

What it verifies
----------------
  0. 정적 HTML(JavaScript 미실행)      raw index.html carries the real measurement week
                                       (측정 주 2026-52 (2026-12-20) · 출처: GenRank.com), not an em dash
  1. 36조합 판정 결과 4종              4 situations × 3 budgets × 3 times = 36 real chip clicks
                                       → the displayed verdict stamp is compared with the
                                       documented rule (A·B·T) recomputed from the sheet's own
                                       evidence lines; all 4 verdict kinds must appear
  2. PNG 판정서 카드                     one combo per verdict kind → 1080×1350 PNG preview
  3. 빈 결과 · API 오류 폴백            route interception simulates:
                                       (a) API 503 + no embedded snapshot → error state + 다시 불러오기
                                       (b) retry after the API recovers → report renders
                                       (c) empty snapshot (scenarios: []) → empty state
                                       (d) embedded snapshot + background 503 → report stays usable
  4. 모바일 390px 가드레일              문서 높이 ≤ 3,150px · 노출 글자 ≤ 2,000자 ·
                                       로딩 문구 0회(첫 리포트 즉시 렌더)

Exit code 0 when every check passes, 1 otherwise. No API key, no login, no cost.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import urllib.request

try:
    from playwright.sync_api import sync_playwright
except ImportError as err:  # pragma: no cover
    print("error: playwright이 필요합니다 (pip install playwright && playwright install chromium)", file=sys.stderr)
    print(f"  detail: {err}", file=sys.stderr)
    sys.exit(2)

KST = dt.timezone(dt.timedelta(hours=9))
SCENARIO_IDS = ["office", "coding", "senior", "academy"]
SCENARIO_NAMES = {"office": "직장인", "coding": "코딩 입문", "senior": "중장년 재취업", "academy": "학원·인강"}
BUDGETS = [("free", "0원 · 무료/국비"), ("mid", "10~30만원"), ("high", "40만원 이상")]
TIMES = [("month", "이번 달 안에"), ("quarter", "3개월 이내"), ("half", "6개월 이상")]
HEADLINES = {"ok": "지금 결제 OK", "free": "무료·국비부터", "wait": "한 주 더 지켜보기", "check": "재확인 필요"}
KIND_ORDER = ["ok", "free", "wait", "check"]

H3200_MOBILE = {"width": 390, "height": 844}
MAX_DOC_HEIGHT = 3150
MAX_TEXT_CHARS = 2000

INIT_SCRIPT = """() => {
  window.__firstFrame = { loadingSeen: false, verdictAt: null, start: performance.now() };
  const check = () => {
    try {
      if (document.body && /불러오는 중/.test(document.body.innerText)) window.__firstFrame.loadingSeen = true;
      if (!window.__firstFrame.verdictAt && document.querySelector('.verdict')) {
        window.__firstFrame.verdictAt = Math.round(performance.now() - window.__firstFrame.start);
      }
    } catch (e) {}
  };
  new MutationObserver(check).observe(document, { subtree: true, childList: true, characterData: true });
  document.addEventListener('DOMContentLoaded', check);
}"""


# ---------------------------------------------------------------- documented rule
def classify_verdict(A: int, B: str, T: int, budget: str, time: str) -> str:
    """Same rule as app.js classifyPaymentVerdict() and the README."""
    if budget == "free":
        return "free"
    if A + T >= 4 and not (budget == "high" and B != "good"):
        return "ok"
    if A + T >= 3:
        if budget == "high" and B != "good":
            return "check"
        if time == "half":
            return "wait"
        return "check"
    return "check"


def parse_evidence(ev_texts: list[str]) -> dict:
    """Recompute A·B·T from the three evidence lines the sheet shows under the stamp."""
    rows = {t.strip()[0]: t.strip() for t in ev_texts if t.strip()}
    r1 = rows.get("①", "")
    r2 = rows.get("②", "")
    r3 = rows.get("③", "")

    m_mention = re.search(r"4주 언급 (\d+)/(\d+)곳", r1)
    mention, total = (int(m_mention.group(1)), int(m_mention.group(2))) if m_mention else (0, 6)
    mention_hi = bool(m_mention) and mention >= total - 1
    m_fp = re.search(r"1순위 (\d+)/(\d+)곳", r1)
    fp_count = int(m_fp.group(1)) if m_fp else 0
    m_comb = re.search(r"합쳐 (\d+)곳", r1)
    combined = int(m_comb.group(1)) if m_comb else fp_count
    if mention_hi and combined >= 4:
        A = 2
    elif mention_hi or combined >= 3:
        A = 1
    else:
        A = 0

    m_cit = re.search(r"이번 주 답변 인용 (\d+)건 중 공공·공식 (\d+)건\((\d+)%\)", r2)
    if m_cit and int(m_cit.group(1)) > 0:
        cit_total, cit_official, share = int(m_cit.group(1)), int(m_cit.group(2)), int(m_cit.group(3))
        B = "good" if share >= 50 else "mid" if share >= 25 else "weak"
    else:
        cit_total, cit_official, share = 0, 0, 0
        B = "none"

    word3 = re.split(r"\s·\s", r3[1:].strip(), maxsplit=1)[0] if r3 else ""
    if word3 in ("유지·상승", "상승"):
        T, s3 = 2, "good"
    elif word3 in ("단기 조정", "정체·혼조", "이력 없음"):
        T, s3 = 1, "mid"
    else:  # 내림 · 이번 주 밖 · 그 외
        T, s3 = 0, "low"
    return {
        "A": A, "B": B, "T": T, "word3": word3, "s3": s3,
        "mention": mention, "total": total, "fp": fp_count, "combined": combined,
        "cit_total": cit_total, "cit_official": cit_official, "cit_share": share,
    }


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "ai-cert-counselor-verify-ui/1.0"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read().decode("utf-8", errors="replace")


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "ai-cert-counselor-verify-ui/1.0"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read()


class Report:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.passed = 0
        self.total = 0

    def add(self, text: str = "") -> None:
        self.lines.append(text)

    def check(self, ok: bool, label: str, detail: str = "") -> bool:
        self.total += 1
        if ok:
            self.passed += 1
        mark = "OK  " if ok else "FAIL"
        self.add(f"  [{mark}] {label}" + (f"  — {detail}" if detail else ""))
        return ok


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Playwright UI 검증 보고서 생성 (36조합 판정·폴백·모바일 가드레일)")
    ap.add_argument("url", nargs="?", default="https://jinrov41-spec.github.io/ai-cert-counselor/")
    ap.add_argument("--out", default="data/ui-verification.txt")
    args = ap.parse_args(argv)
    base = args.url if args.url.endswith("/") else args.url + "/"

    rep = Report()
    checked_at = dt.datetime.now(KST)
    started = checked_at.strftime("%Y-%m-%d %H:%M KST")

    # ---------------- snapshot identity (for the report header) ----------------
    snap_bytes = fetch_bytes(base + "data/week-latest.json")
    snap = json.loads(snap_bytes.decode("utf-8"))
    snap_sha = hashlib.sha256(snap_bytes).hexdigest()
    week_label = snap.get("week_label", "")
    week_start = snap.get("week_start", "")
    mv = ((snap.get("methodology") or {}).get("current") or {}).get("version", "")
    expected_week_phrase = f"측정 주 {week_label} ({week_start})"
    expected_issue_week = f"{expected_week_phrase} · 출처: GenRank.com"
    expected_issue_top = f"제 {week_label}호 · 출처: GenRank.com"

    rep.add(f"AI 자격증 상담소 — UI 검증 보고서  (scripts/verify_ui.py 1.0 · {started})")
    rep.add(f"대상: {base}")
    rep.add(f"스냅샷: {expected_week_phrase} · 방법론 v{mv} · sha256 {snap_sha} · {len(snap_bytes):,} bytes")
    rep.add("실행: 실제 Chromium(Playwright) — 390×844 모바일 뷰포트에서 실제 클릭/탭, 라우트 가로채기로 오류·빈 응답 재현")
    rep.add("")

    # ---------------- 0. static HTML (crawler without JavaScript) ----------------
    rep.add("[0] 정적 HTML (JavaScript 미실행 크롤러가 읽는 index.html 원문)")
    html = fetch_text(base)
    rep.check(expected_issue_week in html, "index.html #issue-week 정적 텍스트에 실제 측정 주", expected_issue_week)
    rep.check("측정 주 —" not in html and "측정 주 –" not in html, "index.html에 ‘측정 주 —’ 자리표시자 없음")
    rep.check(expected_issue_top in html, "index.html #issue-top 정적 텍스트", expected_issue_top)
    rep.check(f"방법론 v{mv} · 서버·로그인·개인정보 수집 없음." in html, "index.html #footer-fine 방법론 버전", f"방법론 v{mv}")
    title_m = re.search(r"<title>(.*?)</title>", html, re.S)
    title_txt = title_m.group(1).strip() if title_m else ""
    rep.check(f"(측정 주 {week_label} · 출처: GenRank.com)" in title_txt, "index.html <title>에 측정 주 포함", title_txt)
    rep.check(html.count(expected_week_phrase) >= 5, "meta description·og·twitter·noscript 등에 측정 주 반영", f"{html.count(expected_week_phrase)}곳")
    rep.add("")

    all_ok = True
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=["--no-sandbox"])
        browser_version = browser.version

        # ---------------- 4. mobile 390 guardrail (fresh context) ----------------
        ctx = browser.new_context(viewport=H3200_MOBILE, device_scale_factor=1, locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.add_init_script("(" + INIT_SCRIPT + ")()")
        page.goto(base, wait_until="networkidle", timeout=45000)
        page.wait_for_selector(".verdict", timeout=10000)
        page.wait_for_timeout(300)
        m = page.evaluate("""() => {
          const norm = (s) => s.replace(/\\s+/g, ' ').trim();
          return {
            docH: document.documentElement.scrollHeight,
            docW: document.documentElement.scrollWidth,
            vw: window.innerWidth,
            textChars: norm(document.body.innerText).length,
            issueWeek: document.getElementById('issue-week')?.textContent || '',
            issueTop: document.getElementById('issue-top')?.textContent || '',
            footerFine: document.getElementById('footer-fine')?.textContent || '',
            title: document.title,
            firstFrame: window.__firstFrame,
            verdictText: norm(document.querySelector('.verdict')?.innerText || '').slice(0, 120),
          };
        }""")
        scenario_heights = []
        for sid in SCENARIO_IDS:
            page.click(f'.scenario-card[data-scenario="{sid}"]')
            page.wait_for_timeout(350)
            h = page.evaluate("() => ({id: location.hash, h: document.documentElement.scrollHeight, len: document.body.innerText.replace(/\\s+/g,' ').trim().length})")
            scenario_heights.append((sid, h["h"], h["len"]))
        ctx.close()

        # ---------------- 1·2. 36 combos + PNG in one mobile dialog ----------------
        ctx = browser.new_context(viewport=H3200_MOBILE, device_scale_factor=1, locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        console_errors: list[str] = []
        page.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))
        page.goto(base, wait_until="networkidle", timeout=45000)
        page.wait_for_selector(".verdict", timeout=10000)
        page.click("#verdict-cta")
        page.wait_for_selector("#verdict-sheet[open]", timeout=5000)

        combos: list[dict] = []
        per_scenario: dict[str, dict] = {}
        for sid in SCENARIO_IDS:
            page.click(f'#sheet-goal .chip[data-goal="{sid}"]')
            page.wait_for_timeout(150)
            # read evidence once (budget/time do not change it)
            page.click('#sheet-budget .chip[data-val="mid"]')
            page.click('#sheet-time .chip[data-val="month"]')
            page.wait_for_selector(".sheet-verdict-label", timeout=3000)
            ev = page.eval_on_selector_all(".sheet-ev-txt", "els => els.map(e => e.innerText.replace(/\\s+/g,' ').trim())")
            parsed = parse_evidence(ev)
            cert = page.inner_text("#sheet-target")
            cert = cert.split("’")[0].lstrip("‘").strip()
            per_scenario[sid] = {"cert": cert, "ev": ev, **parsed}
            for bid, blabel in BUDGETS:
                for tid, tlabel in TIMES:
                    page.click(f'#sheet-budget .chip[data-val="{bid}"]')
                    page.click(f'#sheet-time .chip[data-val="{tid}"]')
                    page.wait_for_timeout(25)
                    shown = page.eval_on_selector(".sheet-verdict-label", "e => e.innerText.trim()")
                    stamp_cls = page.eval_on_selector(".sheet-stamp", "e => e.className")
                    ev_now = page.eval_on_selector_all(".sheet-ev-txt", "els => els.map(e => e.innerText.replace(/\\s+/g,' ').trim())")
                    alt = page.eval_on_selector_all(".sheet-alt", "els => els.map(e => e.innerText.trim())")
                    expected_kind = classify_verdict(parsed["A"], parsed["B"], parsed["T"], bid, tid)
                    expected_head = HEADLINES[expected_kind]
                    combos.append({
                        "scenario": sid, "budget": bid, "time": tid,
                        "expected_kind": expected_kind, "expected": expected_head,
                        "shown": shown, "stamp_cls": stamp_cls.strip(),
                        "ev_same": ev_now == ev, "alt": alt[0] if alt else "",
                        "ok": shown == expected_head and f"is-{expected_kind}" in stamp_cls.split(),
                    })

        # PNG card for one representative combo per verdict kind
        png_results = []
        for kind in KIND_ORDER:
            rep_combo = next((c for c in combos if c["expected_kind"] == kind), None)
            if not rep_combo:
                png_results.append({"kind": kind, "combo": None, "ok": False})
                continue
            page.click(f'#sheet-goal .chip[data-goal="{rep_combo["scenario"]}"]')
            page.click(f'#sheet-budget .chip[data-val="{rep_combo["budget"]}"]')
            page.click(f'#sheet-time .chip[data-val="{rep_combo["time"]}"]')
            page.wait_for_timeout(120)
            page.evaluate("() => { window.__lastVerdictCard = null; }")
            page.click("#sheet-png")
            page.wait_for_function("() => !!window.__lastVerdictCard", timeout=5000)
            card = page.evaluate("""() => {
              const img = document.getElementById('sheet-preview-img');
              const prev = document.getElementById('sheet-preview');
              return { card: window.__lastVerdictCard, previewShown: !prev.hidden, imgW: img.naturalWidth, imgH: img.naturalHeight };
            }""")
            c = card["card"] or {}
            ok = (
                c.get("width") == 1080 and c.get("height") == 1350
                and (c.get("size") or 0) > 100000
                and f"결제판정서_{week_label}_" in (c.get("filename") or "")
                and card["previewShown"] and card["imgW"] == 1080 and card["imgH"] == 1350
            )
            png_results.append({"kind": kind, "combo": rep_combo, "card": c, "previewShown": card["previewShown"], "imgW": card["imgW"], "imgH": card["imgH"], "ok": ok})
        page.click("#sheet-close")
        ctx.close()

        # ---------------- 3. empty result / API error fallbacks ----------------
        fallbacks: dict[str, dict] = {}
        empty_snap = {"week_label": week_label, "week_start": week_start, "scenarios": []}
        empty_js = "window.__GENRANK_SNAPSHOT__=" + json.dumps(empty_snap, ensure_ascii=False, separators=(",", ":")) + ";"

        def new_page(viewport=None):
            c = browser.new_context(viewport=viewport or {"width": 390, "height": 844}, locale="ko-KR")
            p = c.new_page()
            return c, p

        # (a) API 503 + no embedded snapshot → error state + retry button
        ctx, page = new_page()
        page.route("**/data/week-latest.js", lambda r: r.fulfill(status=503, content_type="text/plain", body="Service Unavailable"))
        page.route("**/data/week-latest.json", lambda r: r.fulfill(status=503, content_type="text/plain", body="Service Unavailable"))
        page.goto(base, wait_until="domcontentloaded", timeout=45000)
        page.wait_for_selector(".state-error", timeout=15000)
        err = page.evaluate("""() => ({
          title: document.querySelector('.state-error .state-title')?.innerText || '',
          desc: document.querySelector('.state-error .state-desc')?.innerText || '',
          src: document.querySelector('.state-error .state-stale')?.innerText || '',
          retry: document.querySelector('.state-error .btn-retry')?.innerText || '',
          role: document.querySelector('.state-error')?.getAttribute('role') || '',
          issueWeek: document.getElementById('issue-week')?.textContent || '',
          verdictCount: document.querySelectorAll('.verdict').length,
        })""")
        fallbacks["api_error"] = err
        # (b) retry after the API recovers → report renders
        page.unroute("**/data/week-latest.json")
        page.click(".btn-retry")
        page.wait_for_selector(".verdict", timeout=15000)
        recovered = page.evaluate("""() => ({
          verdict: document.querySelectorAll('.verdict').length,
          errorStates: document.querySelectorAll('.state-error').length,
          scenarioCards: document.querySelectorAll('.scenario-card').length,
          issueWeek: document.getElementById('issue-week')?.textContent || '',
        })""")
        fallbacks["retry_recovered"] = recovered
        ctx.close()

        # (c) empty snapshot (scenarios: []) → empty state
        ctx, page = new_page()
        page.route("**/data/week-latest.js", lambda r: r.fulfill(status=200, content_type="application/javascript; charset=utf-8", body=empty_js))
        page.route("**/data/week-latest.json", lambda r: r.fulfill(status=200, content_type="application/json; charset=utf-8", body=json.dumps(empty_snap, ensure_ascii=False)))
        page.goto(base, wait_until="networkidle", timeout=45000)
        page.wait_for_selector(".state-empty", timeout=10000)
        emp = page.evaluate("""() => ({
          title: document.querySelector('.state-empty .state-title')?.innerText || '',
          desc: document.querySelector('.state-empty .state-desc')?.innerText || '',
          src: document.querySelector('.state-empty .state-stale')?.innerText || '',
          verdictCount: document.querySelectorAll('.verdict').length,
          scenarioCards: document.querySelectorAll('.scenario-card').length,
          issueWeek: document.getElementById('issue-week')?.textContent || '',
        })""")
        fallbacks["empty_snapshot"] = emp
        ctx.close()

        # (d) embedded snapshot present + background refresh 503 → report stays usable
        ctx, page = new_page()
        page.route("**/data/week-latest.json", lambda r: r.fulfill(status=503, content_type="text/plain", body="Service Unavailable"))
        page.goto(base, wait_until="networkidle", timeout=45000)
        page.wait_for_selector(".verdict", timeout=10000)
        page.wait_for_timeout(500)
        deg = page.evaluate("""() => ({
          verdict: document.querySelectorAll('.verdict').length,
          errorStates: document.querySelectorAll('.state-error').length,
          scenarioCards: document.querySelectorAll('.scenario-card').length,
          verifySummary: document.querySelector('#verify > summary')?.innerText.replace(/\\s+/g, ' ').trim() || '',
        })""")
        fallbacks["embedded_plus_bg_error"] = deg
        ctx.close()

        browser.close()

    # ================================ report body ================================
    rep.add("[1] 36조합 판정 결과 (4상황 × 예산 3 × 기간 3 — 실제 칩 클릭)")
    rep.add("  규칙: 예산 0원 → 무료·국비부터 / A+T≥4 이고 (예산 40만원 이상 → B=good) → 지금 결제 OK /")
    rep.add("        A+T≥3 → (40만원 이상 & B≠good) 재확인 필요 · 기간 6개월 이상 → 한 주 더 지켜보기 · 그 외 재확인 필요 / 그 외 재확인 필요")
    rep.add("  A=합의(4주 언급 ≥5/6 & 1순위 합의 ≥4/6 → 2 · 하나만 → 1) · B=근거(이번 주 답변 인용 공공·공식 ≥50% good · ≥25% mid · 그 외 weak) · T=추이(③ good 2 · mid 1 · low 0)")
    rep.add("  기대 판정은 판정서에 표시된 근거 3줄(① 4주 언급·1순위 합의 / ② 공공·공식 비중 / ③ 9주 추이)에서 다시 계산해 화면 스탬프와 비교했습니다.")
    rep.add("")
    for sid in SCENARIO_IDS:
        p = per_scenario[sid]
        rep.add(f"  · {sid:<7} {p['cert']}  →  A={p['A']} (4주 언급 {p['mention']}/{p['total']} · 1순위 {p['fp']}/{p['total']} 합쳐 {p['combined']}) · B={p['B']} (공공·공식 {p['cit_official']}/{p['cit_total']}건 {p['cit_share']}%) · T={p['T']} (③ {p['word3']})")
        for ev in p["ev"]:
            rep.add(f"      근거줄: {ev}")
    rep.add("")
    for c in combos:
        b_label = dict(BUDGETS)[c["budget"]]
        t_label = dict(TIMES)[c["time"]]
        mark = "OK  " if c["ok"] else "FAIL"
        rep.add(f"  [{mark}] {c['scenario']:<7} | {c['budget']:<4} {b_label:<10} | {c['time']:<7} {t_label:<7} | 기대={c['expected']:<10} | 화면={c['shown']:<10} | 스탬프={c['stamp_cls']}"
                + ("" if c["ev_same"] else "  (근거줄 변동!)")
                + (f" | 대안힌트: {c['alt']}" if c["alt"] else ""))
    rep.add("")
    kind_counts = {k: sum(1 for c in combos if c["expected_kind"] == k) for k in KIND_ORDER}
    kind_shown = {h: sum(1 for c in combos if c["shown"] == h) for h in HEADLINES.values()}
    rep.add("  종류별 출현(기대): " + " · ".join(f"{HEADLINES[k]} {kind_counts[k]}개" for k in KIND_ORDER))
    rep.add("  종류별 출현(화면): " + " · ".join(f"{h} {n}개" for h, n in kind_shown.items()))
    rep.add("")
    rep.check(len(combos) == 36, "36조합 전부 실행 (4×3×3)", f"{len(combos)}조합")
    rep.check(all(c["ok"] for c in combos), "36조합 화면 판정 = 규칙 기대값 일치", f"{sum(1 for c in combos if c['ok'])}/36")
    rep.check(all(c["ev_same"] for c in combos), "예산·기간 선택이 근거 3줄을 바꾸지 않음(입력은 판정만 변경)")
    rep.check(all(kind_counts[k] > 0 for k in KIND_ORDER), "판정 4종 모두 출현", ", ".join(f"{HEADLINES[k]} {kind_counts[k]}" for k in KIND_ORDER))
    rep.check(all(kind_shown[h] == kind_counts[k] for k, h in HEADLINES.items()), "화면 판정 라벨 종류별 개수 = 기대 개수")
    rep.add("")

    rep.add("[2] PNG 판정서 카드 (판정 4종 각 1조합 — 버튼 클릭 → 미리보기)")
    for p in png_results:
        c = p.get("combo") or {}
        card = p.get("card") or {}
        if c:
            rep.add(f"  [{'OK  ' if p['ok'] else 'FAIL'}] {HEADLINES[p['kind']]:<10} {c['scenario']}·{c['budget']}·{c['time']} → {card.get('width')}×{card.get('height')} · {card.get('size', 0):,} bytes · {card.get('filename')} · 미리보기 {'표시' if p.get('previewShown') else '숨김'} (img {p.get('imgW')}×{p.get('imgH')})")
        else:
            rep.add(f"  [FAIL] {HEADLINES[p['kind']]} — 해당 조합 없음")
    rep.check(len(png_results) == 4 and all(p["ok"] for p in png_results), "판정 4종 PNG 카드 1080×1350 저장·미리보기", f"{sum(1 for p in png_results if p['ok'])}/4")
    rep.add("")

    rep.add("[3] 빈 결과 · API 오류 폴백 (Playwright 라우트 가로채기로 실제 상태 재현)")
    e = fallbacks["api_error"]
    rep.add(f"  (a) data/week-latest.js·json 모두 HTTP 503 · 임베드 스냅샷 없음 → 오류 상태")
    rep.add(f"      제목: “{e['title']}” · 설명: “{e['desc']}” · 출처: {e['src']} · 버튼: “{e['retry']}” · role={e['role']} · 상단 띠: “{e['issueWeek']}”")
    rep.check(e["title"] == "이번 주 데이터를 받지 못했어요." and e["retry"] == "다시 불러오기" and e["role"] == "alert" and e["verdictCount"] == 0,
              "API 오류(503) → 오류 안내 + 다시 불러오기 버튼, 리포트 미표시", e["title"])
    rep.check(e["issueWeek"] == expected_issue_week, "오류 상태에서도 상단 측정 주 유지", e["issueWeek"])

    r = fallbacks["retry_recovered"]
    rep.add(f"  (b) API 복구 후 “다시 불러오기” 클릭 → verdict {r['verdict']} · 오류상태 {r['errorStates']} · 상황카드 {r['scenarioCards']} · 상단 띠 “{r['issueWeek']}”")
    rep.check(r["verdict"] == 1 and r["errorStates"] == 0 and r["scenarioCards"] == 4, "다시 불러오기 → 정상 리포트 렌더(복구)")

    em = fallbacks["empty_snapshot"]
    rep.add(f"  (c) 빈 스냅샷(scenarios: []) → 빈 상태")
    rep.add(f"      제목: “{em['title']}” · 설명: “{em['desc']}” · 출처: {em['src']} · verdict {em['verdictCount']} · 상황카드 {em['scenarioCards']}")
    rep.check(em["title"] == "이번 주는 아직 리포트가 비어 있어요." and week_start in em["desc"] and em["verdictCount"] == 0,
              "빈 결과(scenarios: []) → 빈 상태 안내 + 측정 주 표시", em["title"])

    d = fallbacks["embedded_plus_bg_error"]
    rep.add(f"  (d) 임베드 스냅샷 정상 + 백그라운드 json만 503 → verdict {d['verdict']} · 오류상태 {d['errorStates']} · 상황카드 {d['scenarioCards']} · 검증 요약 “{d['verifySummary']}”")
    rep.check(d["verdict"] == 1 and d["errorStates"] == 0 and d["scenarioCards"] == 4, "백그라운드 갱신 실패 시 임베드 스냅샷 리포트 유지(무중단)")
    rep.add("")

    rep.add(f"[4] 모바일 390px 가드레일 ({browser_version} · 390×844 · 기본 상황 office)")
    rep.add(f"  문서 높이: {m['docH']:,}px (기준 ≤ {MAX_DOC_HEIGHT:,}px) · 가로 스크롤 폭 {m['docW']} / 뷰포트 {m['vw']}")
    rep.add(f"  노출 글자: {m['textChars']:,}자 (기준 ≤ {MAX_TEXT_CHARS:,}자)")
    rep.add(f"  첫 프레임: 로딩 문구 표시 {'있음' if m['firstFrame']['loadingSeen'] else '0회'} · .verdict 등장 {m['firstFrame']['verdictAt']} ms")
    rep.add(f"  상단 띠: “{m['issueWeek']}” · 헤더: “{m['issueTop']}” · 푸터: “{m['footerFine']}”")
    rep.add(f"  title: {m['title']}")
    rep.add("  상황별 높이: " + " · ".join(f"{sid} {h:,}px/{n:,}자" for sid, h, n in scenario_heights))
    rep.check(m["docH"] <= MAX_DOC_HEIGHT, f"문서 높이 ≤ {MAX_DOC_HEIGHT:,}px", f"{m['docH']:,}px")
    rep.check(max(h for _, h, _ in scenario_heights) <= MAX_DOC_HEIGHT, "4상황 모두 문서 높이 기준 이하", f"최대 {max(h for _, h, _ in scenario_heights):,}px")
    rep.check(m["textChars"] <= MAX_TEXT_CHARS, f"노출 글자 ≤ {MAX_TEXT_CHARS:,}자", f"{m['textChars']:,}자")
    rep.check(m["firstFrame"]["loadingSeen"] is False and m["firstFrame"]["verdictAt"] is not None and m["firstFrame"]["verdictAt"] < 2000,
              "로딩 문구 0회 · 첫 리포트 즉시 렌더(0초 로딩)", f".verdict {m['firstFrame']['verdictAt']} ms")
    rep.check(m["docW"] <= m["vw"], "가로 스크롤 없음", f"{m['docW']} ≤ {m['vw']}")
    rep.check(m["issueWeek"] == expected_issue_week, "런타임 상단 띠 측정 주", m["issueWeek"])
    rep.check(not console_errors, "JS 페이지 오류 0", "; ".join(console_errors[:3]) or "0건")
    rep.add("")

    # combine static-HTML checks with the rest for the final tally
    static_pass = sum(1 for line in rep.lines if line.startswith("  [OK  ]"))
    static_fail = sum(1 for line in rep.lines if line.startswith("  [FAIL]"))
    passed = static_pass
    total = static_pass + static_fail
    all_ok = static_fail == 0
    rep.add(f"RESULT: {passed}/{total} checks passed — {'PASS' if all_ok else 'FAIL'}")
    rep.add("")
    rep.add("참고: 오류·빈 상태는 실제 서비스 장애가 아니라 Playwright가 같은 출처의 data/week-latest.js·json 요청을 가로채")
    rep.add("      503/빈 배열로 응답하게 해 재현한 것입니다. 평소 배포본은 data/week-latest.js 임베드 스냅샷으로 0 ms에 그려집니다.")

    text = "\n".join(rep.lines) + "\n"
    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write(text)
    print(text)
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
