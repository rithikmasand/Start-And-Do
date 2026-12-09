# Start and Do

Start and Do helps you get moving on a goal you've been putting off. Enter your own goal, work on it at your own pace, and log what you finished. The app tracks focus time quietly and rewards the days you show up.

## How it works

- **Home** gives you one next move. Start a goal by answering “What are you putting off?” or resume the action already in progress. The rank pill shows your rank, workday count, and whether today is credited or protected.
- **To-Do** holds your pending goals. You can switch goals, add a link to your work, or ask for a smaller next step when you're stuck.
- **Completed** shows your latest actions first, with the parent goal, local submission date and time, time spent, and a verification badge when Gemini has checked your work. The completion screen also shows your elapsed time and a brief reflection prompt.
- **Consistency calendar** shows the current local year. Brighter green squares mark more focus time, and blue outlines mark Grace Passes. Select a date to see the focus time or add a private reflection. Your current streak and today's focus time appear beneath the calendar.

## Workdays and ranks

Your first completed action each local calendar day earns one workday credit. Missing a full day resets the active streak and rank to **No Rank · 0 workdays**. Your goals, completed actions, and earlier calendar entries stay available.

| Rank | Workdays | Rank | Workdays |
| --- | ---: | --- | ---: |
| Bronze | 1 | Diamond | 75 |
| Silver | 7 | Titanium | 120 |
| Gold | 21 | Vibranium | 180 |
| Platinum | 45 | Adamantium | 250 |

At a milestone, the progress bar fills and a full-screen badge reveal celebrates the new rank. After the reveal, the bar shows progress toward the next tier. Adamantium offers **Keep using the app** and **Finish here**. Reduced-motion settings simplify the reveal and pause the animated background.

The work screen has no visible timer. Time starts when you begin or resume an action, pauses when you set the goal aside, and stops when you log the action or submit proof.

## Tech stack

- **Frontend:** Next.js, React, TypeScript, and Tailwind CSS.
- **Backend:** Python and FastAPI, with SQLite for local development and Turso for deployed progress.
- **Optional AI:** Gemini for next-step suggestions and proof review.

## Run locally

Install Node.js 20.9 or newer with npm and Python 3.11 or newer. From the repository root, run the following commands.

```sh
cd start-and-do
npm install
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
cp .env.example .env
.venv/bin/python -m uvicorn backend.main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

In a second terminal, go to the app folder, run `npm run dev -- --hostname 127.0.0.1`, and open [Start and Do](http://127.0.0.1:3000). Keep using the same hostname so your browser sends the same session cookie. Open the [interactive preview](http://127.0.0.1:3000/preview) to try sample ranks and completed actions.

SQLite stores progress in `.data/progress.sqlite3`. Set `START_AND_DO_DB` to use a different local file. Set `START_AND_DO_API_ORIGIN` if FastAPI runs at a different origin. [Interactive API docs](http://127.0.0.1:8000/docs)

## Gemini proof and Effort Grace Passes

Enter your personal key in **Settings → Gemini**. The browser saves it locally and passes it only on AI requests. To set a server fallback, set `GEMINI_API_KEY` in your local `.env` and restart FastAPI. Keep server secrets out of Git. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`, which accepts text and images and supports structured responses. [Gemini model documentation](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)

Without a usable key, help uses built-in suggestions and an unverified work log is still available. Choose **Verify with proof** before logging if you want Gemini to check an excerpt or screenshot. A passing check records the work and awards that day’s credit if it has not already been earned. The app saves the result without retaining the submitted evidence.

Incomplete proof gives feedback and a choice to retry or **Come back tomorrow**. The latter marks one **Effort Logged** day without adding credit. A second consecutive grace day is unavailable. Record a completed action the following day to keep the streak. The rank demo uses sample data and skips Gemini calls.

## Background settings

Open **Settings → Background** to choose an MP4 or WebM up to 64 MB. The browser keeps the video in IndexedDB and remembers your darkness setting. Reset restores the animated default. Reduced motion uses a still background.

## Deploy to Vercel

Create two Vercel projects from this repository using the root directories below.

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

Run these commands from the app folder.

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m unittest discover -s backend
npm run build
npm run typecheck
```
