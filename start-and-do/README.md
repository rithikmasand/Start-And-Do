# Start and Do

Work on your own pending goals. The first completed action each local day earns one workday credit. Missing a full local calendar day resets the active streak and rank to zero, while saved goals and their history remain available.

## Run locally

Install Node.js with npm and Python 3.11 or newer. Run these commands from this folder.

```sh
npm install
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
cp .env.example .env
.venv/bin/python -m uvicorn backend.main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

In a second terminal, run `npm run dev -- --hostname 127.0.0.1` and open [Start and Do](http://127.0.0.1:3000). Keep using the same hostname so your browser sends the same session cookie. Open [/preview](http://127.0.0.1:3000/preview) to try sample ranks.

SQLite stores progress in `.data/progress.sqlite3`. Set `START_AND_DO_DB` to use a different local file. Set `START_AND_DO_API_ORIGIN` if FastAPI runs at a different origin. [Interactive API docs](http://127.0.0.1:8000/docs)

### Home and consistency

Home shows your next action and a calendar for the current local year. Calendar colors use time from actions submitted on each date. Grace Passes have a blue outline. Select a date to add a private reflection. The current streak includes protected grace days, while rank workdays count completed work. Older credited days still appear when the streak resets.

### Completed history

Open **Completed** to review action dates, durations, parent goals, and proof badges. Timing is silent while you work. Setting a goal aside pauses its clock, and submitting proof stops the clock before the AI check. Earlier records without stored timing are still listed. The rank demo includes sample history and appends actions you finish there.

### Enable Gemini

Enter your personal key in **Settings → Gemini**. The browser saves it locally and passes it only on AI requests. To set a server fallback, set `GEMINI_API_KEY` in your local `.env` and restart FastAPI. Keep server secrets out of Git. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`, which accepts text and images and supports structured responses. [Gemini model documentation](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)

Without a usable key, help uses built-in suggestions and an unverified work log is still available. Choose **Verify with proof** before logging if you want Gemini to check an excerpt or screenshot. A passing check records the work and awards that day’s credit if it has not already been earned. The app saves the result without retaining the submitted evidence.

Incomplete proof gives feedback and a choice to retry or **Come back tomorrow**. The latter marks one **Effort Logged** day without adding credit. A second consecutive grace day is unavailable. Record a completed action the following day to keep the streak. The rank demo uses sample data and skips Gemini calls.

### Background settings

Open **Settings → Background** to choose an MP4 or WebM up to 64 MB. The browser keeps the video in IndexedDB and remembers your darkness setting. Reset restores the animated default. Reduced motion uses a still background.

## Deploy to Vercel

Create two Vercel projects from the same Git repository. If Git treats this folder as `start-and-do` inside a larger repository, use these exact root directory values. For a repository containing only this app, use `.` and `backend` instead.

| Vercel project | Framework | Root directory | Environment variables |
| --- | --- | --- | --- |
| API | FastAPI | `start-and-do/backend` | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and optional `GEMINI_API_KEY` and `GEMINI_MODEL` |
| Web app | Next.js | `start-and-do` | `START_AND_DO_API_ORIGIN` set to the deployed API's HTTPS origin |

1. Create a **Turso Database engine** database with `turso db create start-and-do --tursodb`. Get the database URL with `turso db show start-and-do --url` and a database token with `turso db tokens create start-and-do`. Add both values to the backend project's environment variables. The Python driver expects a Turso Database engine database. [Turso Python quickstart](https://docs.turso.tech/sdk/python/quickstart)
2. Deploy the FastAPI project first. Vercel detects `backend/main.py` and its `app` export. Startup creates any missing tables in Turso. Use the API project's HTTPS origin that the frontend can reach. [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi)
3. Deploy Next.js with the API origin in `START_AND_DO_API_ORIGIN`. Next.js proxies the progress and AI requests under `/api/progress`, so the browser uses the web app's session cookie for all of them. Use separate credentials and databases for preview and production when you want their data isolated. [Vercel environment variables](https://vercel.com/docs/environment-variables)
4. Open the frontend URL, create a test goal, log progress, and refresh to confirm it was saved. Try **Need help starting?** and **Verify with proof** with sample content if you enabled Gemini.

Local progress stays in the local SQLite file. The deployed app uses its own browser session and database.

## Checks

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m unittest discover -s backend
npm run build
npm run typecheck
```
