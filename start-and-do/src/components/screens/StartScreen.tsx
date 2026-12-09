"use client";

import { PrimaryButton } from "@/components/PrimaryButton";
import { RankBadge } from "@/components/RankBadge";
import type { Goal, PreviewId } from "@/lib/flow";
import { PREVIEW_WORKDAYS } from "@/lib/flow";
import { rankFor, workdayLabel } from "@/lib/ranks";

type StartScreenProps = {
  draft: string;
  preview: PreviewId;
  workdayCount: number;
  finishedGoals: number;
  goals: Goal[];
  onDraft: (value: string) => void;
  onStart: () => void;
  onPreview: (preview: PreviewId) => void;
  onResume: (goalId: string) => void;
  onReset: () => void;
};

const PREVIEWS: { id: PreviewId; label: string }[] = [
  { id: "gold", label: "20 workdays · Gold unlock" },
  { id: "regular", label: "10 workdays · regular day" },
  { id: "adamantium", label: "249 workdays · Adamantium locked" },
];

export function StartScreen({
  draft,
  preview,
  workdayCount,
  finishedGoals,
  goals,
  onDraft,
  onStart,
  onPreview,
  onResume,
  onReset,
}: StartScreenProps) {
  const rank = rankFor(workdayCount, finishedGoals);
  const paused = goals.filter((goal) => goal.status !== "finished");
  const finished = goals.filter((goal) => goal.status === "finished");

  return (
    <div className="screen-stack">
      <header className="topbar">
        <p className="wordmark">Start and Do</p>
        <p className="rank-chip">
          <RankBadge id={rank.id} size="sm" />
          <span>
            {rank.name}
            <span className="rank-chip__count">{workdayLabel(workdayCount)}</span>
          </span>
        </p>
      </header>

      <form
        className="stack-lg"
        onSubmit={(event) => {
          event.preventDefault();
          onStart();
        }}
      >
        <label className="ask-label" htmlFor="putting-off">
          What are you putting off?
        </label>
        <input
          id="putting-off"
          className="ask-input"
          value={draft}
          placeholder="Finish my lab report"
          autoComplete="off"
          onChange={(event) => onDraft(event.target.value)}
        />
        <PrimaryButton type="submit" disabled={!draft.trim()}>
          Start and do
        </PrimaryButton>
      </form>

      <fieldset className="preview-box">
        <legend>Practice ranks</legend>
        <p className="hint">Sample progress for this visit. Switching clears the session. A real save arrives in the next stage.</p>
        <div className="chip-row" role="radiogroup" aria-label="Practice ranks">
          {PREVIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              role="radio"
              aria-checked={preview === item.id}
              onClick={() => onPreview(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="hint">This visit starts at {PREVIEW_WORKDAYS[preview]} workdays, not counting today.</p>
      </fieldset>

      {paused.length > 0 ? (
        <section className="stack" aria-label="Saved tasks">
          {paused.map((goal) => (
            <article key={goal.id} className="saved-card">
              <p className="kicker">Still going</p>
              <h2 className="saved-title">{goal.finishLine}</h2>
              <p>{goal.currentAction}</p>
              <p className="hint">
                {goal.completed.length === 1 ? "1 action done" : `${goal.completed.length} actions done`}
              </p>
              <button type="button" className="secondary-btn" onClick={() => onResume(goal.id)}>
                Resume
              </button>
            </article>
          ))}
        </section>
      ) : null}

      {finished.length > 0 ? (
        <section className="stack" aria-label="Finished goals">
          {finished.map((goal) => (
            <article key={goal.id} className="saved-card">
              <p className="kicker">Finished</p>
              <h2 className="saved-title">{goal.finishLine}</h2>
            </article>
          ))}
        </section>
      ) : null}

      {goals.length > 0 ? (
        <button type="button" className="reset-btn" onClick={onReset}>
          Reset this practice
        </button>
      ) : null}
    </div>
  );
}
