"""Local progress API for Start and Do."""

import json
from hashlib import sha256
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Annotated, Callable, Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StringConstraints, model_validator

if __package__:
    from . import accountability, action_history, activity, gemini
else:
    import accountability
    import action_history
    import activity
    import gemini

BACKEND = Path(__file__).resolve().parent
LADDER = json.loads((BACKEND / "rank-ladder.json").read_text())
COOKIE = "start_and_do_session"
Text = Annotated[str, StringConstraints(max_length=600)]
GoalId = Annotated[str, StringConstraints(pattern=r"^goal-[1-9][0-9]*$", max_length=40)]
Timezone = Annotated[str, StringConstraints(min_length=1, max_length=100)]
AI_LIMITS = {"suggestion": 60, "proof": 20}


class Goal(BaseModel):
    id: GoalId
    puttingOff: Text
    finishLine: Text
    link: Annotated[str, StringConstraints(max_length=2048)]
    status: Literal["active", "paused", "finished"]
    completed: list[Text] = Field(max_length=5000)
    currentAction: Text
    doneWhen: Text
    shrinkRoot: Text
    shrinkStep: int = Field(ge=0)
    stepOptIn: bool = False


class Snapshot(BaseModel):
    goals: list[Goal] = Field(default_factory=list, max_length=500)
    activeGoalId: str | None = None
    nextGoalNumber: int = Field(default=1, ge=1)
    closed: bool = False

    @model_validator(mode="after")
    def check_goal_references(self):
        ids = {goal.id for goal in self.goals}
        if len(ids) != len(self.goals):
            raise ValueError("Goal IDs must be unique.")
        if self.activeGoalId is not None and self.activeGoalId not in ids:
            raise ValueError("The selected goal must exist.")
        if any(int(goal_id.split("-")[1]) >= self.nextGoalNumber for goal_id in ids):
            raise ValueError("The next goal ID must be unused.")
        if any(goal.status == "active" and goal.id != self.activeGoalId for goal in self.goals):
            raise ValueError("Only the selected goal can be active.")
        return self


class Update(BaseModel):
    snapshot: Snapshot
    revision: int = Field(ge=0)
    operationId: UUID
    timezone: Timezone
    completedGoalId: GoalId | None = None
    proofReview: UUID | None = None
    graceReview: UUID | None = None
    startTiming: bool = False


class SuggestionRequest(BaseModel):
    goalId: GoalId
    goal: Text
    currentStep: Text = ""
    move: Literal["start", "smaller", "next"]


class ReflectionUpdate(BaseModel):
    day: date
    timezone: Timezone
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class ProofImage(BaseModel):
    mimeType: gemini.ImageMime
    base64: Annotated[str, StringConstraints(min_length=1, max_length=gemini.MAX_IMAGE_BASE64)]


class ProofRequest(BaseModel):
    goalId: GoalId
    timezone: Timezone
    finishGoal: bool = False
    excerpt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)] | None = None
    image: ProofImage | None = None

    @model_validator(mode="after")
    def check_evidence(self):
        if (self.excerpt is None) == (self.image is None):
            raise ValueError("Send either an excerpt or a screenshot.")
        if self.image and not gemini.valid_image(self.image.mimeType, self.image.base64):
            raise ValueError("Use a PNG, JPEG, or WebP screenshot up to 2 MB.")
        return self


def proof_fingerprint(goal: Goal, finished: bool) -> str:
    data = [goal.puttingOff, goal.currentAction if goal.stepOptIn and not finished else ""]
    return sha256(json.dumps(data).encode()).hexdigest()


def rank_for(workdays: int, finished_goals: int) -> dict:
    eligible = [tier for tier in LADDER if workdays >= tier["at"]
                and (tier["id"] != "adamantium" or finished_goals > 0)]
    current = eligible[-1] if eligible else {"id": "none", "name": "No rank yet", "at": 0}
    following = LADDER[len(eligible)] if len(eligible) < len(LADDER) else None
    span = following["at"] - current["at"] if following else 0
    into = min(workdays - current["at"], span) if span else workdays - current["at"]
    return {
        "id": current["id"], "name": current["name"], "into": into, "span": span,
        "fraction": into / span if span else 1,
        "nextName": following["name"] if following else None,
        "adamantiumLocked": workdays >= LADDER[-1]["at"] and finished_goals == 0,
        "workdays": workdays,
    }


def check_update(previous: Snapshot, update: Update) -> None:
    before = {goal.id: goal for goal in previous.goals}
    after = {goal.id: goal for goal in update.snapshot.goals}
    if not before.keys() <= after.keys() or update.snapshot.nextGoalNumber < previous.nextGoalNumber:
        raise HTTPException(422, "Saved goals cannot be deleted by this update.")

    if update.completedGoalId is not None:
        if update.completedGoalId != previous.activeGoalId or update.completedGoalId not in before:
            raise HTTPException(422, "Select a saved goal before completing an action.")

    for goal in after.values():
        old = before.get(goal.id)
        previous_actions = old.completed if old else []
        is_completion = goal.id == update.completedGoalId
        if goal.completed[:len(previous_actions)] != previous_actions or len(goal.completed) != len(previous_actions) + is_completion:
            raise HTTPException(422, "Only the selected goal can receive one new completed action.")
        if is_completion and (not goal.completed[-1].strip() or old.status == "finished"):
            raise HTTPException(422, "A completed action must belong to an unfinished goal.")
        if old and old.status == "finished" and goal.status != "finished":
            raise HTTPException(422, "A finished goal must stay finished.")
        if goal.status == "finished" and not goal.completed:
            raise HTTPException(422, "Complete an action before finishing the goal.")


def create_app(
    database: Path | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> FastAPI:
    db_path = database or Path(os.environ.get("START_AND_DO_DB") or BACKEND.parent / ".data/progress.sqlite3")
    turso_url = os.environ.get("TURSO_DATABASE_URL", "").strip() if database is None else ""
    turso_token = os.environ.get("TURSO_AUTH_TOKEN", "").strip() if database is None else ""

    @contextmanager
    def db():
        if turso_url:
            from turso_serverless import Row, connect

            connection = connect(turso_url, auth_token=turso_token)
            connection.row_factory = Row
        else:
            connection = sqlite3.connect(db_path, timeout=5)
            connection.row_factory = sqlite3.Row
        try:
            with connection:
                connection.execute("PRAGMA foreign_keys = ON")
                yield connection
        finally:
            connection.close()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if bool(turso_url) != bool(turso_token) or (os.environ.get("VERCEL") and database is None and not turso_url):
            raise RuntimeError("Configure both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN on the backend.")
        if turso_url and not turso_url.startswith(("turso://", "libsql://", "https://")):
            raise RuntimeError("Use the Turso Cloud database URL for a database created with --tursodb.")
        if not turso_url:
            db_path.parent.mkdir(parents=True, exist_ok=True)
        with db() as connection:
            if not turso_url:
                connection.execute("PRAGMA journal_mode = WAL")
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS progress (
                    session TEXT PRIMARY KEY,
                    revision INTEGER NOT NULL DEFAULT 0,
                    snapshot TEXT NOT NULL,
                    last_operation TEXT,
                    last_result TEXT
                );
                CREATE TABLE IF NOT EXISTS workdays (
                    session TEXT NOT NULL REFERENCES progress(session),
                    work_date TEXT NOT NULL,
                    PRIMARY KEY (session, work_date)
                );
                CREATE TABLE IF NOT EXISTS proof_checks (
                    session TEXT NOT NULL REFERENCES progress(session),
                    goal_id TEXT NOT NULL,
                    completion_number INTEGER NOT NULL,
                    verdict TEXT NOT NULL CHECK (verdict IN ('matches', 'unclear')),
                    PRIMARY KEY (session, goal_id, completion_number)
                );
                CREATE TABLE IF NOT EXISTS ai_calls (
                    session TEXT NOT NULL REFERENCES progress(session),
                    kind TEXT NOT NULL,
                    day TEXT NOT NULL,
                    used INTEGER NOT NULL,
                    PRIMARY KEY (session, kind, day)
                );
            """)
            connection.executescript(accountability.TABLES)
            connection.executescript(action_history.TABLES)
            connection.executescript(activity.TABLES)
        yield

    api = FastAPI(title="Start and Do", lifespan=lifespan)

    @api.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError):
        if request.url.path == "/api/progress/proof":
            return JSONResponse({"detail": "Use an excerpt up to 4,000 characters or a PNG, JPEG, or WebP up to 2 MB."}, status_code=422)
        return await request_validation_exception_handler(request, error)

    def saved_goal(connection, request, goal_id):
        session = request.cookies.get(COOKIE)
        row = connection.execute("SELECT snapshot FROM progress WHERE session = ?", (session,)).fetchone()
        if not row:
            raise HTTPException(401, "Open the app first to start a browser session.")
        snapshot = Snapshot.model_validate_json(row["snapshot"])
        goal = next((goal for goal in snapshot.goals if goal.id == goal_id), None)
        if goal is None:
            raise HTTPException(404, "This goal was not found.")
        return session, goal

    def reserve_ai_call(connection, session, kind):
        day = now().astimezone(timezone.utc).date().isoformat()
        result = connection.execute("""
            INSERT INTO ai_calls (session, kind, day, used) VALUES (?, ?, ?, 1)
            ON CONFLICT (session, kind, day) DO UPDATE SET used = used + 1 WHERE used < ?
        """, (session, kind, day, AI_LIMITS[kind]))
        return result.rowcount == 1

    def ai_key(request: Request) -> str:
        provided = request.headers.get("X-Start-And-Do-Gemini-Key", "").strip()
        if provided and (len(provided) > 256 or not provided.isascii() or not all(
            char.isalnum() or char in "_-" for char in provided
        )):
            raise HTTPException(422, "Check the Gemini API key in Settings.")
        return gemini.api_key(provided)

    @api.post("/api/progress/suggestion")
    def suggest(body: SuggestionRequest, request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        key = ai_key(request)
        with db() as connection:
            session, goal = saved_goal(connection, request, body.goalId)
            if goal.status == "finished" or not key or not reserve_ai_call(connection, session, "suggestion"):
                return {"step": None}
        step = gemini.suggest_step(body.goal.strip() or goal.puttingOff, body.move, body.currentStep, len(goal.completed), key)
        return {"step": step}

    @api.post("/api/progress/proof")
    def proof(body: ProofRequest, request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        key = ai_key(request)
        submitted_at = now()
        day = accountability.local_day(submitted_at, body.timezone).isoformat()
        with db() as connection:
            connection.execute("BEGIN IMMEDIATE")
            session, goal = saved_goal(connection, request, body.goalId)
            if goal.status != "active":
                raise HTTPException(409, "Resume this goal before checking proof.")
            if not key or not reserve_ai_call(connection, session, "proof"):
                return {"verdict": "unavailable"}
            timing = action_history.pause(connection, session, goal.id, submitted_at)
        evidence = (body.image.mimeType, body.image.base64) if body.image else body.excerpt
        context = f"Goal: {goal.puttingOff}"
        if not body.finishGoal and goal.stepOptIn and goal.currentAction.strip():
            context += f"\nAction: {goal.currentAction}"
        result = gemini.check_proof(context, evidence, key, body.finishGoal)
        if result is None:
            return {"verdict": "unavailable"}
        review = str(UUID(bytes=secrets.token_bytes(16), version=4))
        with db() as connection:
            connection.execute("""
                INSERT INTO proof_attempts (id, session, goal_id, work_date, completion_number, fingerprint, finished, verdict)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (review, session, goal.id, day, len(goal.completed) + 1, proof_fingerprint(goal, body.finishGoal), int(body.finishGoal), result.verdict))
            action_history.save_proof_time(connection, review, timing)
        return {"verdict": result.verdict, "review": review, "feedback": result.feedback}

    def consume_review(connection, session, review_id, goal, day, expected_verdict, finished=False):
        if goal is None:
            raise HTTPException(409, "Resume the reviewed goal and check proof again.")
        updated = connection.execute("""
            UPDATE proof_attempts SET used = 1
            WHERE id = ? AND session = ? AND goal_id = ? AND work_date = ?
              AND completion_number = ? AND verdict = ? AND used = 0
              AND (? = 'unclear' OR (finished = ? AND fingerprint = ?))
        """, (str(review_id), session, goal.id, day.isoformat(), len(goal.completed) + 1,
              expected_verdict, expected_verdict, int(finished), proof_fingerprint(goal, finished)))
        if updated.rowcount != 1:
            raise HTTPException(409, "This proof check expired. Please submit proof again.")

    @api.put("/api/progress/reflection")
    def save_reflection(body: ReflectionUpdate, request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        today = accountability.local_day(now(), body.timezone)
        if body.day.year != today.year or body.day > today:
            raise HTTPException(422, "Choose a day in this year up to today.")
        session = request.cookies.get(COOKIE)
        with db() as connection:
            if not connection.execute("SELECT 1 FROM progress WHERE session = ?", (session,)).fetchone():
                raise HTTPException(401, "Open the app first to start a browser session.")
            activity.set_reflection(connection, session, body.day, body.note)
        return {"date": body.day.isoformat(), "note": body.note}

    def snapshot_response(connection, session, snapshot, revision, today: date, zone_name: str, transition=None):
        workdays, daily = accountability.streak(connection, session, today)
        proof_results = {}
        verdicts = {}
        for row in connection.execute(
            "SELECT goal_id, completion_number, verdict FROM proof_checks WHERE session = ? ORDER BY completion_number",
            (session,),
        ):
            verdicts[(row["goal_id"], row["completion_number"])] = row["verdict"]
            proof_results[row["goal_id"]] = {"completionNumber": row["completion_number"], "verdict": row["verdict"]}
        pending_checks = {
            (row["goal_id"], row["completion_number"])
            for row in connection.execute(
                "SELECT DISTINCT goal_id, completion_number FROM proof_attempts WHERE session = ? AND work_date = ?",
                (session, today.isoformat()),
            )
        }
        daily["proofRequired"] = [goal.id for goal in snapshot.goals if (goal.id, len(goal.completed) + 1) in pending_checks]
        finished = sum(goal.status == "finished" for goal in snapshot.goals)
        history = action_history.history(connection, session, snapshot.goals, verdicts)
        return {
            "snapshot": snapshot.model_dump(), "revision": revision, "workdays": workdays,
            "rank": rank_for(len(workdays), finished), "transition": transition, "proofResults": proof_results, "daily": daily,
            "history": history, "activity": activity.calendar(connection, session, today, zone_name, history),
        }

    @api.get("/api/progress")
    def load_progress(request: Request, response: Response, timezone: Timezone = "UTC"):
        session = request.cookies.get(COOKIE)
        response.headers["Cache-Control"] = "no-store"
        today = accountability.local_day(now(), timezone)
        with db() as connection:
            row = connection.execute(
                "SELECT revision, snapshot FROM progress WHERE session = ?", (session,)
            ).fetchone()
            if row:
                return snapshot_response(connection, session, Snapshot.model_validate_json(row["snapshot"]), row["revision"], today, timezone)
            session = secrets.token_urlsafe(32)
            snapshot = Snapshot()
            connection.execute("INSERT INTO progress (session, snapshot) VALUES (?, ?)", (session, snapshot.model_dump_json()))
            response.set_cookie(COOKIE, session, max_age=365 * 86400, httponly=True,
                                samesite="strict", secure=request.url.scheme == "https" or bool(os.environ.get("VERCEL")), path="/api/progress")
            return snapshot_response(connection, session, snapshot, 0, today, timezone)

    @api.put("/api/progress")
    def save_progress(update: Update, request: Request, response: Response):
        session = request.cookies.get(COOKIE)
        response.headers["Cache-Control"] = "no-store"
        submitted_at = now()
        today = accountability.local_day(submitted_at, update.timezone)

        with db() as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute("SELECT * FROM progress WHERE session = ?", (session,)).fetchone()
            if not row:
                raise HTTPException(401, "Open the app first to start a browser session.")
            operation = str(update.operationId)
            if operation == row["last_operation"]:
                saved = json.loads(row["last_result"])
                snapshot = Snapshot.model_validate_json(row["snapshot"])
                return snapshot_response(connection, session, snapshot, row["revision"], today, update.timezone, saved["transition"])
            if update.revision != row["revision"]:
                raise HTTPException(409, "Progress changed in another tab. Reload to get the latest version.")

            previous = Snapshot.model_validate_json(row["snapshot"])
            check_update(previous, update)
            previous_days, daily = accountability.streak(connection, session, today)
            finished_before = sum(goal.status == "finished" for goal in previous.goals)
            previous_rank = rank_for(len(previous_days), finished_before)
            chosen = next((goal for goal in previous.goals if goal.id == previous.activeGoalId), None)
            selected = next((goal for goal in update.snapshot.goals if goal.id == update.snapshot.activeGoalId), None)
            if chosen and (not selected or chosen.id != selected.id or selected.status == "paused"):
                action_history.pause(connection, session, chosen.id, submitted_at)
            if update.startTiming:
                if not selected or selected.status != "active" or update.completedGoalId or update.graceReview:
                    raise HTTPException(422, "Open an unfinished action before starting it.")
                action_history.start(connection, session, selected.id, submitted_at)
            credited = False
            grace_denied = False

            if update.proofReview:
                if not update.completedGoalId or update.graceReview:
                    raise HTTPException(422, "A passed proof must accompany one completed action.")
                completed_goal = next(goal for goal in update.snapshot.goals if goal.id == update.completedGoalId)
                finished = completed_goal.status == "finished"
                if proof_fingerprint(chosen, finished) != proof_fingerprint(completed_goal, finished):
                    raise HTTPException(409, "The goal or action changed. Check proof again.")
                consume_review(connection, session, update.proofReview, chosen, today, "matches", finished)
            if update.graceReview:
                if update.completedGoalId:
                    raise HTTPException(422, "An effort day does not award workday credit.")
                consume_review(connection, session, update.graceReview, chosen, today, "unclear")
                if daily["status"] == "open":
                    grace_denied = not daily["canUseGrace"]
                    if not grace_denied:
                        connection.execute("INSERT OR IGNORE INTO effort_days VALUES (?, ?)", (session, today.isoformat()))

            if update.completedGoalId:
                finished_action = next(goal for goal in update.snapshot.goals if goal.id == update.completedGoalId)
                if not update.proofReview and connection.execute("""
                    SELECT 1 FROM proof_attempts
                    WHERE session = ? AND goal_id = ? AND work_date = ? AND completion_number = ?
                    LIMIT 1
                """, (session, chosen.id, today.isoformat(), len(chosen.completed) + 1)).fetchone():
                    raise HTTPException(409, "This work log needs a passing proof check. Try again or save an effort day.")
                credited = connection.execute(
                    "INSERT OR IGNORE INTO workdays (session, work_date) VALUES (?, ?)", (session, today.isoformat())
                ).rowcount == 1
                if update.proofReview:
                    connection.execute("""
                        INSERT INTO proof_checks (session, goal_id, completion_number, verdict)
                        VALUES (?, ?, ?, 'matches')
                    """, (session, update.completedGoalId, len(chosen.completed) + 1))
                action_history.complete(connection, session, finished_action, submitted_at, update.proofReview)

            transition = {
                "previousRank": previous_rank, "finishedGoalsBefore": finished_before,
                "credited": credited, "graceDenied": grace_denied,
            }
            result = snapshot_response(connection, session, update.snapshot, update.revision + 1, today, update.timezone, transition)
            connection.execute(
                "UPDATE progress SET revision = ?, snapshot = ?, last_operation = ?, last_result = ? WHERE session = ?",
                (result["revision"], update.snapshot.model_dump_json(), operation, json.dumps({"transition": transition}), session),
            )
            return result

    return api


app = create_app()
