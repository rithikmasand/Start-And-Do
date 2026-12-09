"""Silent timers and the completed action log."""

from datetime import datetime, timezone

TABLES = """
CREATE TABLE IF NOT EXISTS action_timers (
    session TEXT NOT NULL REFERENCES progress(session),
    goal_id TEXT NOT NULL,
    started_at TEXT NOT NULL,
    active_since TEXT,
    elapsed REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (session, goal_id)
);
CREATE TABLE IF NOT EXISTS completed_actions (
    session TEXT NOT NULL REFERENCES progress(session),
    goal_id TEXT NOT NULL,
    completion_number INTEGER NOT NULL,
    action TEXT NOT NULL,
    goal TEXT NOT NULL,
    started_at TEXT,
    completed_at TEXT NOT NULL,
    duration_seconds INTEGER,
    PRIMARY KEY (session, goal_id, completion_number)
);
CREATE INDEX IF NOT EXISTS completed_actions_by_submission
    ON completed_actions (session, completed_at DESC);
CREATE TABLE IF NOT EXISTS proof_action_times (
    proof_id TEXT PRIMARY KEY REFERENCES proof_attempts(id),
    started_at TEXT,
    completed_at TEXT NOT NULL,
    duration_seconds INTEGER
);
"""

Timing = tuple[str | None, str, int | None]


def start(connection, session: str, goal_id: str, at: datetime) -> None:
    stamp = at.astimezone(timezone.utc).isoformat(timespec="milliseconds")
    connection.execute("""
        INSERT INTO action_timers (session, goal_id, started_at, active_since)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (session, goal_id) DO UPDATE SET active_since = excluded.active_since
        WHERE action_timers.active_since IS NULL
    """, (session, goal_id, stamp, stamp))


def pause(connection, session: str, goal_id: str, at: datetime) -> Timing:
    stamp = at.astimezone(timezone.utc).isoformat(timespec="milliseconds")
    row = connection.execute("""
        SELECT started_at, active_since, elapsed FROM action_timers
        WHERE session = ? AND goal_id = ?
    """, (session, goal_id)).fetchone()
    if not row:
        return None, stamp, None

    elapsed = row["elapsed"]
    if row["active_since"] is not None:
        elapsed += max(0, (at - datetime.fromisoformat(row["active_since"])).total_seconds())
        connection.execute("""
            UPDATE action_timers SET active_since = NULL, elapsed = ?
            WHERE session = ? AND goal_id = ?
        """, (elapsed, session, goal_id))
    return row["started_at"], stamp, int(elapsed)


def save_proof_time(connection, review: str, timing: Timing) -> None:
    connection.execute("INSERT INTO proof_action_times VALUES (?, ?, ?, ?)", (review, *timing))


def complete(connection, session: str, goal, at: datetime, review_id=None) -> None:
    proof = connection.execute("""
        SELECT started_at, completed_at, duration_seconds FROM proof_action_times WHERE proof_id = ?
    """, (str(review_id),)).fetchone() if review_id else None
    timing = (proof["started_at"], proof["completed_at"], proof["duration_seconds"]) if proof else pause(connection, session, goal.id, at)
    connection.execute("""
        INSERT INTO completed_actions
          (session, goal_id, completion_number, action, goal, started_at, completed_at, duration_seconds)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (session, goal.id, len(goal.completed), goal.completed[-1], goal.puttingOff, *timing))
    connection.execute("DELETE FROM action_timers WHERE session = ? AND goal_id = ?", (session, goal.id))


def history(connection, session: str, goals, verdicts: dict) -> list[dict]:
    items = {}
    for row in connection.execute("""
        SELECT goal_id, completion_number, action, goal, started_at, completed_at, duration_seconds
        FROM completed_actions WHERE session = ? ORDER BY completed_at DESC, completion_number DESC
    """, (session,)):
        key = (row["goal_id"], row["completion_number"])
        items[key] = {
            "goalId": key[0], "completionNumber": key[1],
            "action": row["action"], "goal": row["goal"],
            "startedAt": row["started_at"], "completedAt": row["completed_at"],
            "durationSeconds": row["duration_seconds"], "verdict": verdicts.get(key),
        }

    # Existing work logs predate timing. Keep their wording and verification status.
    for goal in reversed(goals):
        for number, action in reversed(list(enumerate(goal.completed, 1))):
            key = (goal.id, number)
            if key not in items:
                items[key] = {
                    "goalId": goal.id, "completionNumber": number, "action": action, "goal": goal.puttingOff,
                    "startedAt": None, "completedAt": None, "durationSeconds": None, "verdict": verdicts.get(key),
                }
    return list(items.values())
