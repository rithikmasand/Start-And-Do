import { ConsistencyHeatmap } from "@/components/ConsistencyHeatmap";
import { PrimaryButton } from "@/components/PrimaryButton";
import type { ActivityCalendar } from "@/lib/activity";
import type { Goal } from "@/lib/flow";

type HomeProps = {
  goal: Goal | null;
  draft: string;
  ready: boolean;
  busy: boolean;
  calendar: ActivityCalendar | null;
  today: string | null;
  streak: number;
  onDraft: (value: string) => void;
  onStart: () => void;
  onResume: () => void;
  onReflect?: (date: string, note: string) => Promise<string>;
};

export function HomeScreen({ goal, draft, ready, busy, calendar, today, streak, onDraft, onStart, onResume, onReflect }: HomeProps) {
  const step = goal?.currentAction.trim();
  const hasNextStep = goal?.stepOptIn && step && goal.completed.at(-1) !== step;
  return (
    <div className="home-layout">
      <section className="home-action home-glass" aria-label="Your next move">
        {!ready ? <p className="hint" role="status">Loading your workspace…</p> : goal ? (
          <>
            <h1 className="accomplishment">{hasNextStep ? step : goal.puttingOff}</h1>
            <PrimaryButton onClick={onResume} disabled={busy}>Resume</PrimaryButton>
          </>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); if (draft.trim()) onStart(); }}>
            <h1 className="accomplishment"><label htmlFor="putting-off">What are you putting off?</label></h1>
            <input className="ask-input" id="putting-off" value={draft} maxLength={240}
              placeholder="Finish my lab report" autoComplete="off" required
              onChange={(event) => onDraft(event.target.value)}
            />
            <PrimaryButton type="submit" disabled={busy || !draft.trim()}>Start and do</PrimaryButton>
          </form>
        )}
      </section>
      {calendar && today && <ConsistencyHeatmap calendar={calendar} today={today} streak={streak} onReflect={onReflect} />}
    </div>
  );
}
