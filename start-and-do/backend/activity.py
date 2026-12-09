"""Calendar-day activity and personal reflections for the Home screen."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

TABLES = """
CREATE TABLE IF NOT EXISTS daily_reflections (
    session TEXT NOT NULL REFERENCES progress(session),
    day TEXT NOT NULL,
    note TEXT NOT NULL,
    PRIMARY KEY (session, day)
);
"""


def calendar(connection, session: str, today: date, zone_name: str, history: list[dict]) -> dict:
    first_day = date(today.year, 1, 1).isoformat()
    last_day = today.isoformat()
    zone = ZoneInfo(zone_name)
    days = {}

    def entry(key):
        return days.setdefault(key, {"date": key, "credited": False, "grace": False,
                                     "actions": 0, "focusSeconds": None, "note": ""})

    for row in connection.execute("""
        SELECT work_date, 'credited' AS kind FROM workdays WHERE session = ? AND work_date BETWEEN ? AND ?
        UNION ALL
        SELECT work_date, 'grace' AS kind FROM effort_days WHERE session = ? AND work_date BETWEEN ? AND ?
    """, (session, first_day, last_day, session, first_day, last_day)):
        entry(row["work_date"])[row["kind"]] = True

    for action in history:
        if action["completedAt"] is None:
            continue
        key = datetime.fromisoformat(action["completedAt"]).astimezone(zone).date().isoformat()
        if not first_day <= key <= last_day:
            continue
        item = entry(key)
        item["actions"] += 1
        if action["durationSeconds"] is not None:
            item["focusSeconds"] = (item["focusSeconds"] or 0) + action["durationSeconds"]

    for row in connection.execute("""
        SELECT day, note FROM daily_reflections WHERE session = ? AND day BETWEEN ? AND ?
    """, (session, first_day, last_day)):
        entry(row["day"])["note"] = row["note"]

    return {"year": today.year, "days": sorted(days.values(), key=lambda item: item["date"])}


def set_reflection(connection, session: str, day: date, note: str) -> None:
    if note:
        connection.execute("""
            INSERT INTO daily_reflections (session, day, note) VALUES (?, ?, ?)
            ON CONFLICT (session, day) DO UPDATE SET note = excluded.note
        """, (session, day.isoformat(), note))
    else:
        connection.execute("DELETE FROM daily_reflections WHERE session = ? AND day = ?", (session, day.isoformat()))
