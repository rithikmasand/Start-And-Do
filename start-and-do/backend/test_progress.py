import sqlite3
import unittest
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.main import COOKIE, create_app

URL = "/api/progress"


def goal(number=1, completed=None, status="active"):
    return {
        "id": f"goal-{number}", "puttingOff": f"Finish report {number}",
        "finishLine": f"Report {number} submitted", "link": "", "status": status,
        "completed": completed or [], "currentAction": "Open the draft",
        "doneWhen": "Draft is open", "shrinkRoot": "Open the draft", "shrinkStep": 0,
    }


class ProgressTest(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.database = Path(folder) / "progress.sqlite3"
        self.now = datetime(2026, 12, 8, 19, tzinfo=timezone.utc)
        self.clock = lambda: self.now
        self.client = self.enterContext(TestClient(create_app(self.database, self.clock)))
        self.client.get(URL).raise_for_status()

    def save(self, goals, revision, active="goal-1", complete=None, operation=None, start=False):
        return self.client.put(URL, json={
            "snapshot": {"goals": goals, "activeGoalId": active, "nextGoalNumber": len(goals) + 1},
            "revision": revision, "operationId": operation or str(uuid4()),
            "timezone": "Asia/Kolkata", "completedGoalId": complete, "startTiming": start,
        })

    def test_workdays_follow_browser_date_and_reset_after_a_break(self):
        created = self.save([goal()], revision=0).raise_for_status().json()
        self.assertEqual(created["workdays"], [])
        self.assertEqual(created["rank"]["id"], "none")
        first = self.save([goal(completed=["First action"])], 1, complete="goal-1").raise_for_status().json()
        self.assertEqual(first["workdays"], ["2026-12-09"])
        self.assertEqual(first["rank"]["id"], "bronze")
        same_day = self.save([goal(completed=["First action", "Second action"])], 2, complete="goal-1").raise_for_status().json()
        self.assertEqual(same_day["workdays"], first["workdays"])
        self.assertFalse(same_day["transition"]["credited"])
        self.now = datetime(2026, 12, 15, 5, tzinfo=timezone.utc)
        reset = self.client.get(URL, params={"timezone": "Asia/Kolkata"}).raise_for_status().json()
        self.assertEqual(reset["rank"]["workdays"], 0)
        self.assertTrue(reset["daily"]["reset"])
        self.assertEqual(reset["snapshot"]["goals"][0]["completed"], ["First action", "Second action"])
        later = self.save([goal(completed=["First action", "Second action", "Third action"])], 3, complete="goal-1").raise_for_status().json()
        self.assertEqual(later["workdays"], ["2026-12-15"])
        self.assertFalse(later["daily"]["reset"])

    def test_task_switch_and_server_restart_keep_both_goals(self):
        self.save([goal()], 0).raise_for_status()
        self.save([goal(status="paused"), goal(2)], 1, active="goal-2").raise_for_status()
        cookie = self.client.cookies.get(COOKIE)
        with TestClient(create_app(self.database, self.clock)) as reopened:
            loaded = reopened.get(URL, headers={"Cookie": f"{COOKIE}={cookie}"}).raise_for_status().json()
            self.assertEqual(loaded["snapshot"]["activeGoalId"], "goal-2")
            self.assertEqual([item["status"] for item in loaded["snapshot"]["goals"]], ["paused", "active"])
            isolated = reopened.get(URL).raise_for_status().json()
            self.assertEqual(isolated["snapshot"]["goals"], [])

    def test_retry_is_idempotent_and_stale_updates_are_rejected(self):
        self.save([goal()], 0).raise_for_status()
        operation = str(uuid4())
        first = self.save([goal(completed=["Action"])], 1, complete="goal-1", operation=operation).raise_for_status().json()
        replay = self.save([goal(completed=["Action"])], 1, complete="goal-1", operation=operation).raise_for_status().json()
        self.assertEqual(first, replay)
        self.assertEqual(self.save([goal()], 1).status_code, 409)
        self.assertEqual(self.save([goal(completed=["Action", "Undeclared"])], 2).status_code, 422)

    def test_adamantium_requires_both_250_days_and_a_finished_goal(self):
        created = self.save([goal()], 0).raise_for_status().json()
        self.assertEqual(created["rank"]["id"], "none")
        with closing(sqlite3.connect(self.database)) as connection, connection:
            session = self.client.cookies.get(COOKIE)
            dates = [date(2026, 12, 9) - timedelta(days=day) for day in range(1, 250)]
            connection.executemany(
                "INSERT INTO workdays VALUES (?, ?)", [(session, day.isoformat()) for day in dates]
            )
        current = self.client.get(URL, params={"timezone": "Asia/Kolkata"}).raise_for_status().json()
        self.assertEqual(current["rank"]["id"], "vibranium")
        self.assertFalse(current["rank"]["adamantiumLocked"])
        locked = self.save([goal(completed=["Action"])], 1, complete="goal-1").raise_for_status().json()
        self.assertEqual(len(locked["workdays"]), 250)
        self.assertTrue(locked["rank"]["adamantiumLocked"])
        graduated = self.save([goal(completed=["Action"], status="finished")], 2).raise_for_status().json()
        self.assertEqual(graduated["rank"]["id"], "adamantium")
        self.assertEqual(graduated["transition"]["previousRank"]["id"], "vibranium")

    def test_history_tracks_work_segments_and_survives_refresh(self):
        started = self.now
        self.save([goal()], 0, start=True).raise_for_status()
        self.now += timedelta(minutes=5)
        self.save([goal(status="paused")], 1).raise_for_status()
        self.now += timedelta(hours=3)
        self.save([goal()], 2, start=True).raise_for_status()
        self.now += timedelta(minutes=13, seconds=40)
        expected = {
            "goalId": "goal-1", "completionNumber": 1, "action": "Drafted the summary",
            "goal": "Finish report 1", "startedAt": started.isoformat(timespec="milliseconds"),
            "completedAt": self.now.isoformat(timespec="milliseconds"), "durationSeconds": 1120,
            "verdict": None,
        }
        result = self.save([goal(completed=["Drafted the summary"])], 3, complete="goal-1").raise_for_status().json()
        self.assertEqual(result["history"], [expected])
        self.assertEqual(self.client.get(URL).json()["history"], [expected])

        self.save([goal(completed=["Drafted the summary"])], 4, start=True).raise_for_status()
        self.now += timedelta(seconds=18)
        result = self.save([goal(completed=["Drafted the summary", "Edited the draft"])], 5,
                           complete="goal-1").raise_for_status().json()
        self.assertEqual([entry["action"] for entry in result["history"]], ["Edited the draft", "Drafted the summary"])
        self.assertEqual(result["history"][0]["durationSeconds"], 18)
        self.assertEqual(result["rank"]["workdays"], 1)

    def test_calendar_follows_local_timezone_and_keeps_old_activity_after_reset(self):
        self.save([goal()], 0, start=True).raise_for_status()
        self.now += timedelta(minutes=22)
        outcome = self.save([goal(completed=["Drafted a section"])], 1, complete="goal-1").raise_for_status().json()
        day = outcome["activity"]["days"][0]
        self.assertEqual(day["date"], "2026-12-09")
        self.assertEqual(day["focusSeconds"], 1320)
        self.assertEqual(day["actions"], 1)
        self.assertTrue(day["credited"])
        self.assertEqual(outcome["daily"]["streakDays"], 1)

        saved = self.client.put(URL + "/reflection", json={
            "day": "2026-12-09", "timezone": "Asia/Kolkata", "note": "Opening the draft helped.",
        }).raise_for_status().json()
        self.assertEqual(saved["note"], "Opening the draft helped.")
        self.assertEqual(self.client.put(URL + "/reflection", json={
            "day": "2026-12-10", "timezone": "Asia/Kolkata", "note": "Future note",
        }).status_code, 422)

        self.now += timedelta(days=2)
        fresh = self.client.get(URL, params={"timezone": "Asia/Kolkata"}).raise_for_status().json()
        self.assertEqual(fresh["daily"]["streakDays"], 0)
        self.assertEqual(fresh["activity"]["days"][0]["note"], "Opening the draft helped.")
        self.assertEqual(fresh["activity"]["days"][0]["focusSeconds"], 1320)

    def test_legacy_history_keeps_original_notes_without_inventing_dates(self):
        self.save([goal()], 0).raise_for_status()
        session = self.client.cookies.get(COOKIE)
        with closing(sqlite3.connect(self.database)) as connection, connection:
            from json import dumps

            connection.execute("UPDATE progress SET snapshot = ? WHERE session = ?", (
                dumps({"goals": [goal(completed=["Old action"])], "activeGoalId": "goal-1", "nextGoalNumber": 2}),
                session,
            ))
        entry = self.client.get(URL).json()["history"][0]
        self.assertEqual(entry["action"], "Old action")
        self.assertIsNone(entry["completedAt"])
        self.assertIsNone(entry["durationSeconds"])

    def test_a_finished_goal_alone_does_not_unlock_adamantium(self):
        self.save([goal()], 0).raise_for_status()
        self.save([goal(completed=["Action"])], 1, complete="goal-1").raise_for_status()
        current = self.save([goal(completed=["Action"], status="finished")], 2).raise_for_status().json()
        self.assertEqual(current["rank"]["id"], "bronze")


if __name__ == "__main__":
    unittest.main()
