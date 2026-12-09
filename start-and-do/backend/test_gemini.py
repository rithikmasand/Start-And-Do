import base64
import io
import json
import sqlite3
import unittest
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.test_progress import goal

URL = "/api/progress"
KEY_HEADER = "X-Start-And-Do-Gemini-Key"


class GeminiTest(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.db = Path(folder) / "progress.sqlite3"
        self.now = datetime(2026, 12, 8, 20, tzinfo=timezone.utc)
        self.client = self.enterContext(TestClient(create_app(self.db, lambda: self.now)))
        self.progress()
        self.enterContext(patch.dict("os.environ", {"GEMINI_API_KEY": "fake-server-key"}))
        self.save(goal(), 0).raise_for_status()

    def progress(self):
        return self.client.get(URL, params={"timezone": "Asia/Kolkata"}).raise_for_status().json()

    def save(self, item, revision, complete=None, **review):
        return self.client.put(URL, json={
            "snapshot": {"goals": [item], "activeGoalId": "goal-1", "nextGoalNumber": 2},
            "revision": revision, "operationId": str(uuid4()), "timezone": "Asia/Kolkata",
            "completedGoalId": complete, **review,
        })

    def provider(self, value):
        data = {"candidates": [{"content": {"parts": [{"text": json.dumps(value)}]}}]}
        return patch("backend.gemini.urlopen", return_value=io.BytesIO(json.dumps(data).encode()))

    def review(self, *, excerpt=None, image=None, finish=False, headers=None):
        return self.client.post(URL + "/proof", headers=headers, json={
            "goalId": "goal-1", "timezone": "Asia/Kolkata", "finishGoal": finish,
            "excerpt": excerpt, "image": image,
        })

    def test_suggestion_prefers_personal_key_without_persisting_it(self):
        result = {"action": "Open the draft.", "doneWhen": "The draft is open."}
        with self.provider(result) as network:
            response = self.client.post(URL + "/suggestion", headers={KEY_HEADER: "fake-personal-key"}, json={
                "goalId": "goal-1", "goal": "Finish my report", "move": "start",
            }).raise_for_status().json()
        self.assertEqual(response["step"], result)
        request = network.call_args.args[0]
        self.assertEqual(request.get_header("X-goog-api-key"), "fake-personal-key")
        self.assertEqual(json.loads(request.data)["generationConfig"]["responseMimeType"], "application/json")
        self.assertEqual(self.progress()["revision"], 1)
        with closing(sqlite3.connect(self.db)) as connection:
            self.assertNotIn("fake-personal-key", "\n".join(connection.iterdump()))

    def test_no_key_uses_fallbacks_and_keeps_unverified_work_available(self):
        with patch.dict("os.environ", {"GEMINI_API_KEY": ""}), patch("backend.gemini.urlopen") as network:
            suggestion = self.client.post(URL + "/suggestion", json={
                "goalId": "goal-1", "goal": "Finish the report", "move": "smaller",
            }).raise_for_status().json()
            proof = self.review(excerpt="Draft introduction").raise_for_status().json()
        network.assert_not_called()
        self.assertIsNone(suggestion["step"])
        self.assertEqual(proof["verdict"], "unavailable")
        result = self.save(goal(completed=["Finish report"]), 1, "goal-1").raise_for_status().json()
        self.assertEqual(result["rank"]["workdays"], 1)

    def test_screenshot_pass_is_consumed_with_credit_and_saved_without_evidence(self):
        encoded = base64.b64encode(b"\x89PNG\r\n\x1a\nexample payload").decode()
        with self.provider({"verdict": "matches", "feedback": ""}) as network:
            result = self.review(
                image={"mimeType": "image/png", "base64": encoded}, finish=True,
                headers={KEY_HEADER: "fake-personal-key"},
            ).raise_for_status().json()
        self.assertEqual(result["verdict"], "matches")
        request = network.call_args.args[0]
        self.assertEqual(request.get_header("X-goog-api-key"), "fake-personal-key")
        self.assertEqual(json.loads(request.data)["contents"][0]["parts"][1]["inlineData"]["data"], encoded)
        self.assertEqual(self.progress()["rank"]["workdays"], 0)
        self.assertEqual(self.save(goal(completed=["Finish report"]), 1, "goal-1", proofReview=result["review"]).status_code, 409)
        progress = self.save(goal(completed=["Finish report"], status="finished"), 1, "goal-1",
                             proofReview=result["review"]).raise_for_status().json()
        self.assertEqual(progress["proofResults"]["goal-1"], {"completionNumber": 1, "verdict": "matches"})
        self.assertEqual(progress["rank"]["workdays"], 1)
        self.assertEqual(self.save(goal(completed=["Finish report", "Again"], status="finished"), 2,
                                  "goal-1", proofReview=result["review"]).status_code, 422)
        with closing(sqlite3.connect(self.db)) as connection:
            dump = "\n".join(connection.iterdump())
        self.assertNotIn(encoded, dump)
        self.assertNotIn("fake-personal-key", dump)

    def test_verified_history_stops_at_proof_submission(self):
        self.save(goal(), 1, startTiming=True).raise_for_status()
        self.now += timedelta(seconds=73)
        submitted_at = self.now.isoformat(timespec="milliseconds")

        def respond(_request, timeout):
            self.now += timedelta(seconds=6)
            data = {"candidates": [{"content": {"parts": [{"text": '{"verdict":"matches","feedback":""}'}]}}]}
            return io.BytesIO(json.dumps(data).encode())

        with patch("backend.gemini.urlopen", side_effect=respond):
            proof = self.review(excerpt="Here is the completed draft.").raise_for_status().json()
        result = self.save(goal(completed=["Draft complete"]), 2, "goal-1",
                           proofReview=proof["review"]).raise_for_status().json()
        entry = result["history"][0]
        self.assertEqual(entry["completedAt"], submitted_at)
        self.assertEqual(entry["durationSeconds"], 73)
        self.assertEqual(entry["verdict"], "matches")

    def test_incomplete_evidence_can_protect_one_day_but_not_credit_work(self):
        self.save(goal(completed=["Yesterday's draft"]), 1, "goal-1").raise_for_status()
        self.now += timedelta(days=1)
        excerpt = "Private unverified excerpt"
        feedback = "Show the final section of the draft."
        with self.provider({"verdict": "unclear", "feedback": feedback}) as network:
            proof = self.review(excerpt=excerpt).raise_for_status().json()
        self.assertEqual(network.call_args.args[0].get_header("X-goog-api-key"), "fake-server-key")
        self.assertEqual(proof["feedback"], feedback)
        self.assertEqual(self.progress()["rank"]["workdays"], 1)
        self.assertEqual(self.save(goal(completed=["Yesterday's draft", "Today"]), 2, "goal-1").status_code, 409)
        self.assertEqual(self.save(goal(completed=["Yesterday's draft", "Today"]), 2, "goal-1",
                                   proofReview=proof["review"]).status_code, 409)
        pause = self.save(goal(completed=["Yesterday's draft"], status="paused"), 2,
                          graceReview=proof["review"]).raise_for_status().json()
        self.assertEqual(pause["daily"]["status"], "effort")
        self.assertEqual(pause["daily"]["streakDays"], 2)
        self.assertTrue(pause["activity"]["days"][-1]["grace"])
        self.assertIsNone(pause["activity"]["days"][-1]["focusSeconds"])
        self.assertEqual(pause["rank"]["workdays"], 1)
        self.now += timedelta(days=1)
        self.assertEqual(self.progress()["rank"]["workdays"], 1)
        self.now += timedelta(days=1)
        self.assertTrue(self.progress()["daily"]["reset"])
        self.assertEqual(self.progress()["rank"]["workdays"], 0)
        with closing(sqlite3.connect(self.db)) as connection:
            self.assertNotIn(excerpt, "\n".join(connection.iterdump()))

    def test_following_day_completed_action_keeps_streak_and_consecutive_grace_is_denied(self):
        self.save(goal(completed=["Day one"]), 1, "goal-1").raise_for_status()
        self.now += timedelta(days=1)
        with self.provider({"verdict": "unclear", "feedback": "Show another section."}):
            first = self.review(excerpt="Draft").raise_for_status().json()
        self.save(goal(completed=["Day one"], status="paused"), 2, graceReview=first["review"]).raise_for_status()
        self.now += timedelta(days=1)
        self.save(goal(completed=["Day one"]), 3).raise_for_status()
        with self.provider({"verdict": "unclear", "feedback": "Show another section."}):
            second = self.review(excerpt="Outline").raise_for_status().json()
        declined = self.save(goal(completed=["Day one"], status="paused"), 4,
                             graceReview=second["review"]).raise_for_status().json()
        self.assertTrue(declined["transition"]["graceDenied"])
        self.assertEqual(declined["daily"]["status"], "open")
        self.save(goal(completed=["Day one"]), 5).raise_for_status()
        with self.provider({"verdict": "matches", "feedback": ""}):
            passed = self.review(excerpt="Completed draft section").raise_for_status().json()
        result = self.save(goal(completed=["Day one", "Day three"]), 6, "goal-1",
                           proofReview=passed["review"]).raise_for_status().json()
        self.assertEqual(result["rank"]["workdays"], 2)

    def test_rejects_invalid_image_and_falls_back_on_invalid_model_output(self):
        with patch("backend.gemini.urlopen") as network:
            invalid = self.review(image={"mimeType": "image/png", "base64": "private-invalid-image"})
        network.assert_not_called()
        self.assertEqual(invalid.status_code, 422)
        self.assertNotIn("private-invalid-image", invalid.text)
        with self.provider({"step": "wrong shape"}):
            result = self.client.post(URL + "/suggestion", json={
                "goalId": "goal-1", "goal": "Finish the report", "move": "next",
            }).raise_for_status().json()
        self.assertIsNone(result["step"])


if __name__ == "__main__":
    unittest.main()
