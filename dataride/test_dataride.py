"""
TEST: kan vi hente ryttere, resultater og UCI-point direkte fra UCI DataRide?

- Skriver INTET til databasen eller Google Sheets.
- Ingen omgåelse af spærringer: får vi nej fra UCI, stopper testen og siger det.
- Kørselsloggen er offentlig, så den viser kun optællinger og enkelte navne.
"""

import os
import sys
import time
from collections import defaultdict

import requests

BASE = "https://dataride.uci.ch/iframe"
ROAD = 10
MEN_ELITE = 22

# Faste id'er til testen. Den rigtige import skal selv finde den nyeste rangliste.
SEASON_2027 = 477
MOMENT_29_DEC_2026 = 208785
TOUR_2026 = 76399

# Kendte tal, aflæst på UCI's side 29. december 2026
EXPECTED = [
    ("Stage 6", "POGAČAR Tadej", 210.0),
    ("Stage 6", "VINGEGAARD HANSEN Jonas", 150.0),
    ("Stage 1", "VINGEGAARD HANSEN Jonas", 26.25),  # holdtidskørsel
]

session = requests.Session()
session.headers.update({
    "User-Agent": "Cykelmanager-test/0.1 (+https://cykelmanager.dk)",
    "X-Requested-With": "XMLHttpRequest",
})

calls = 0
lines = []
failures = []


def say(text):
    print(text, flush=True)
    lines.append(text)


def check(ok, text):
    say(f"{'✅' if ok else '❌'} {text}")
    if not ok:
        failures.append(text)


def post(path, data):
    global calls
    time.sleep(0.5)
    calls += 1
    r = session.post(f"{BASE}/{path}/", data=data, timeout=60)
    if r.status_code != 200:
        raise RuntimeError(
            f"{path}: HTTP {r.status_code}, server={r.headers.get('server')}, "
            f"cf-mitigated={r.headers.get('cf-mitigated')}"
        )
    try:
        return r.json()
    except ValueError:
        raise RuntimeError(f"{path}: svaret var ikke JSON ({len(r.text)} tegn)")


def rows(payload):
    return payload.get("data") or [] if isinstance(payload, dict) else payload


def paging(size, page=1):
    return {"take": size, "skip": (page - 1) * size, "page": page, "pageSize": size}


def get_paged(path, data, size):
    out, page = [], 1
    while True:
        payload = post(path, {**data, **paging(size, page)})
        batch = rows(payload)
        out += batch
        total = payload.get("total", len(out)) if isinstance(payload, dict) else len(out)
        if not batch or len(out) >= total:
            return out
        page += 1


def get_ranking():
    filters = [("RaceTypeId", 0), ("CategoryId", MEN_ELITE),
               ("SeasonId", SEASON_2027), ("MomentId", MOMENT_29_DEC_2026)]
    data = {"rankingId": 1, "disciplineId": ROAD, "rankingTypeId": 1}
    for i, (field, value) in enumerate(filters):
        data[f"filter[filters][{i}][field]"] = field
        data[f"filter[filters][{i}][value]"] = value
    return get_paged("ObjectRankings", data, 1000)


def key(name, birth):
    return (" ".join((name or "").split()).upper(), birth)


def main():
    start = time.time()
    say("## Test af UCI DataRide\n")

    riders = get_ranking()
    ids = {r["UciId"] for r in riders if r.get("UciId")}
    check(len(riders) >= 1000, f"Hentede {len(riders)} ryttere")
    check(len(ids) == len(riders), f"{len(ids)} har et unikt UCI-ID")
    say(f"- Med hold: {sum(bool(r.get('TeamName')) for r in riders)}")

    by_key = defaultdict(set)
    for r in riders:
        by_key[key(r["DisplayName"], r["BirthDate"])].add(r["UciId"])
    dup = sum(len(v) > 1 for v in by_key.values())
    check(dup == 0, f"{dup} ryttere deler både navn og fødselsdato")
    for r in riders:
        if len(by_key[key(r["DisplayName"], r["BirthDate"])]) > 1:
            say(f"  - dublet: plads {r['Rank']}, {r['DisplayName']}, {r['NationName']}, "
                f"{r['TeamName']}, {r['Points']} point")

    races = get_paged("Races", {"disciplineId": ROAD, "competitionId": TOUR_2026}, 40)
    check(len(races) == 22, f"Tour de France 2026: {len(races)} af 22 dele fundet")

    points = {}
    for stage in ("Stage 6", "Stage 1"):
        race = next(r for r in races if (r.get("RaceName") or "").strip() == stage)
        events = rows(post("Events", {"disciplineId": ROAD, "raceId": race["Id"]}))
        event = next(e for e in events if e["EventName"] == "Stage Classification")
        results = get_paged("Results", {"disciplineId": ROAD, "eventId": event["EventId"]}, 300)
        check(len(results) > 150, f"{stage}: {len(results)} resultater hentet")

        missing = []
        for r in results:
            points[(stage, r["DisplayName"])] = r.get("PointPcR")
            if not by_key.get(key(r["DisplayName"], r["BirthDate"])):
                missing.append(r)
        say(f"- {stage}: {len(results) - len(missing)} koblet til UCI-ID, "
            f"{len(missing)} ikke fundet på ranglisten")
        lost = [r["DisplayName"] for r in missing if r.get("PointPcR")]
        check(not lost, f"{stage}: {len(lost)} ryttere med point mangler kobling {lost[:5]}")
        if missing:
            for m in missing[:5]:
                surname = m["DisplayName"].split()[0].upper()
                near = [(r["DisplayName"], r["BirthDate"] == m["BirthDate"]) for r in riders
                        if r["DisplayName"].upper().split()[0] == surname]
                same_day = [r["DisplayName"] for r in riders if r["BirthDate"] == m["BirthDate"]]
                say(f"  - {m['DisplayName']} ({m.get('TeamName')}): samme efternavn "
                    f"(navn, samme fødselsdato) {near}; samme fødselsdato {same_day}")

    for stage, name, expected in EXPECTED:
        got = points.get((stage, name))
        check(got is not None and abs(float(got) - expected) < 0.01,
              f"{stage}, {name}: {got} point (forventet {expected})")

    say(f"\n{calls} kald på {time.time() - start:.0f} sekunder")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        check(False, f"Testen stoppede: {type(e).__name__}: {e}")
    say(f"\n**Resultat: {'FEJL' if failures else 'ALT OK'}**")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
    sys.exit(1 if failures else 0)
