"""Current workday streak derived from historical credits and grace days."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException

DAY = timedelta(days=1)

TABLES = """
CREATE TABLE IF NOT EXISTS effort_days (
    session TEXT NOT NULL REFERENCES progress(session),
    work_date TEXT NOT NULL,
    PRIMARY KEY (session, work_date)
);
CREATE TABLE IF NOT EXISTS proof_attempts (
    id TEXT PRIMARY KEY,
    session TEXT NOT NULL REFERENCES progress(session),
    goal_id TEXT NOT NULL,
    work_date TEXT NOT NULL,
    completion_number INTEGER NOT NULL,
    fingerprint TEXT NOT NULL,
    finished INTEGER NOT NULL,
    verdict TEXT NOT NULL CHECK (verdict IN ('matches', 'unclear')),
    used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS proof_attempts_by_work_log
    ON proof_attempts (session, work_date, goal_id, completion_number);
"""


def local_day(at: datetime, zone_name: str) -> date:
    try:
        return at.astimezone(ZoneInfo(zone_name)).date()
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(422, "Invalid browser time zone.") from None


def streak(connection, session: str, today: date) -> tuple[list[str], dict]:
    key = today.isoformat()
    credits, effort = set(), set()
    for row in connection.execute("""
        SELECT work_date, 1 AS credited FROM workdays WHERE session = ? AND work_date <= ?
        UNION ALL
        SELECT work_date, 0 AS credited FROM effort_days WHERE session = ? AND work_date <= ?
    """, (session, key, session, key)):
        (credits if row["credited"] else effort).add(row["work_date"])

    activity = credits | effort
    cursor = today if key in activity else today - DAY
    active = []
    streak_days = 0
    while (day := cursor.isoformat()) in activity:
        streak_days += 1
        if day in credits:
            active.append(day)
        cursor -= DAY
    yesterday = (today - DAY).isoformat()
    return list(reversed(active)), {
        "date": key,
        "streakDays": streak_days,
        "status": "credited" if key in credits else "effort" if key in effort else "open",
        "reset": bool(credits) and not active,
        "canUseGrace": key in effort or key in credits or yesterday not in effort or yesterday in credits,
    }
