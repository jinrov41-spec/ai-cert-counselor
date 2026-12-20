#!/usr/bin/env python3
"""Sanity-check a GenRank weekly snapshot before it is committed.

Checks structure and internal consistency (rankings ordered, first picks tied to
answers, 9-week history decoded, no API key material in the JSON).

    python3 scripts/verify_snapshot.py data/week-latest.json
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys

CORE_SCENARIO_IDS = ["office", "coding", "senior"]
KEY_PATTERN = re.compile(r"grk_[A-Za-z0-9]{8,}")


def fail(errors, msg):
    errors.append(msg)


def main(path: str) -> int:
    with open(path, encoding="utf-8") as fh:
        raw = fh.read()
    errors = []
    if KEY_PATTERN.search(raw):
        fail(errors, "snapshot contains something that looks like a GenRank API key")
    data = json.loads(raw)

    for key in ["week_start", "week_label", "methodology", "models", "categories", "scenarios", "source"]:
        if key not in data:
            fail(errors, f"missing top-level key: {key}")
    if errors:
        return report(errors)

    try:
        d = dt.date.fromisoformat(data["week_start"])
        if d.weekday() != 6:
            fail(errors, f"week_start {data['week_start']} is not a Sunday (GenRank week starts Sunday KST)")
    except ValueError:
        fail(errors, f"week_start is not a date: {data['week_start']!r}")
    if data.get("source", {}).get("name") != "GenRank.com":
        fail(errors, "source.name must be GenRank.com")
    models = data.get("models") or []
    if len(models) < 5:
        fail(errors, f"expected the Korean panel of 6 surfaces, found {len(models)}")
    model_ids = [m.get("model_id") for m in models]

    scenarios = data.get("scenarios") or []
    ids = [s.get("id") for s in scenarios]
    for cid in CORE_SCENARIO_IDS:
        if cid not in ids:
            fail(errors, f"core scenario missing: {cid}")

    for sc in scenarios:
        sid = sc.get("id")
        q = sc.get("question") or {}
        if not q.get("text") or not q.get("slug"):
            fail(errors, f"{sid}: question text/slug missing")
        if q.get("status") == "retired":
            fail(errors, f"{sid}: question is retired ({q.get('slug')})")
        responses = sc.get("responses") or []
        if len(responses) != len(models):
            fail(errors, f"{sid}: {len(responses)} responses for {len(models)} models")
        for r in responses:
            if r.get("status") == "ok" and not (r.get("response_text") or "").strip():
                fail(errors, f"{sid}: ok response without text ({r.get('model_id')})")
            ranks = [e.get("rank") for e in (r.get("entities") or [])]
            if any(rank is not None and not isinstance(rank, int) for rank in ranks):
                fail(errors, f"{sid}: non-integer entity rank ({r.get('model_id')})")

        cells = (sc.get("cells_4w") or {}).get("cells") or []
        if not cells:
            fail(errors, f"{sid}: cells_4w is empty")
        for row in cells:
            if len(row) != 5:
                fail(errors, f"{sid}: malformed cell row")
                break

        hist = sc.get("history") or {}
        derived = hist.get("derived") or {}
        weekly = derived.get("weekly") or []
        if len(weekly) < 2:
            fail(errors, f"{sid}: 9-week history has too few weeks ({len(weekly)})")
        if weekly:
            last = weekly[-1]
            if last.get("week_start") != sc.get("week_start"):
                fail(errors, f"{sid}: history last week {last.get('week_start')} != scenario week {sc.get('week_start')}")
            ranks = sorted(r["rank"] for r in last.get("ranking") or [])
            if ranks != list(range(1, len(ranks) + 1)):
                fail(errors, f"{sid}: weekly ranking is not a 1..N permutation")
            for r in last.get("ranking") or []:
                if r.get("mentioned_by", 0) > (last.get("panel_size") or 0):
                    fail(errors, f"{sid}: mentioned_by exceeds panel size ({r.get('name')})")
        pts = hist.get("points") or []
        for p in pts[:5]:
            if len(p) != 5:
                fail(errors, f"{sid}: malformed history point")
                break

        picks = (sc.get("derived") or {}).get("first_picks") or []
        if len(picks) != len(models):
            fail(errors, f"{sid}: first_picks has {len(picks)} entries, expected {len(models)}")
        resp_by_model = {r.get("model_id"): r for r in responses}
        for p in picks:
            mid = p.get("model_id")
            r = resp_by_model.get(mid) or {}
            first_expected = None
            ents = sorted([e for e in (r.get("entities") or []) if e.get("rank") is not None], key=lambda e: e["rank"])
            if r.get("status") == "ok" and ents:
                first_expected = ents[0].get("name")
            first_actual = (p.get("first") or {}).get("name") if p.get("first") else None
            if first_expected != first_actual:
                fail(errors, f"{sid}/{mid}: first pick {first_actual!r} != response entity[0] {first_expected!r}")

    cat_key = scenarios[0].get("category_key") if scenarios else None
    cat = (data.get("categories") or {}).get(cat_key)
    if not cat:
        fail(errors, f"category {cat_key!r} missing from snapshot")
    else:
        rows = ((cat.get("rankings") or {}).get("rankings")) or []
        ranks = [r.get("rank") for r in rows]
        if ranks != sorted(ranks) or (ranks and ranks[0] != 1):
            fail(errors, "category rankings are not ordered from rank 1")
        if not (cat.get("citations") or {}).get("types"):
            fail(errors, "category citations.types missing")
        if not (cat.get("graph") or {}).get("edges"):
            fail(errors, "category graph.edges missing")

    return report(errors, data)


def report(errors, data=None) -> int:
    if errors:
        print("snapshot verification FAILED:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1
    print(
        f"snapshot ok: week {data['week_label']} ({data['week_start']}), "
        f"{len(data['scenarios'])} scenarios, {len(data['categories'])} categories, "
        f"{len(data['models'])} AI surfaces"
    )
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: verify_snapshot.py path/to/week-latest.json", file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
