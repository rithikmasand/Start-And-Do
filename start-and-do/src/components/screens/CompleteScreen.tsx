"use client";

import { formatDuration, type CompletedAction } from "@/lib/history";
import { proofLabel, type ProofReceipt } from "@/lib/progress";
import { PrimaryButton } from "@/components/PrimaryButton";
import { RankMoment } from "@/components/RankMoment";
import type { Completion, Goal } from "@/lib/flow";
import type { RankState } from "@/lib/ranks";

type CompleteScreenProps = {
  completion: Completion;
  entry?: CompletedAction;
  rank?: RankState;
  proof?: ProofReceipt;
  goal: Goal;
  finishedGoals: number;
  finishedExample: string | null;
  onKeepGoing: () => void;
  onDoneForToday: () => void;
  onFinishGoal: () => void;
  onKeepUsing: () => void;
  onFinishHere: () => void;
  onStartSomethingElse: () => void;
};

export function CompleteScreen({
  completion,
  entry,
  rank,
  proof,
  goal,
  finishedGoals,
  finishedExample,
  onKeepGoing,
  onDoneForToday,
  onFinishGoal,
  onKeepUsing,
  onFinishHere,
  onStartSomethingElse,
}: CompleteScreenProps) {
  const play = completion.adamantiumUnlock && completion.previousWorkdays === completion.workdays ? "adamantium" : completion.creditPlay;
  const graduated = completion.adamantiumUnlock;
  const goalDone = completion.goalFinished;

  return (
    <div className="complete-layout">
      <div className="screen-stack complete-body">
        <header className="topbar">
          <p className="wordmark">Start and Do</p>
        </header>

        <div className="done-mark" aria-hidden="true">
          <svg viewBox="0 0 72 72">
            <circle className="done-mark__disc" cx="36" cy="36" r="32" />
            <path className="done-mark__check" pathLength={1} d="M20 38.5 31.5 49 53 25" />
          </svg>
        </div>

        <div>
          <p className="kicker">{goalDone ? "Goal finished" : "Progress logged"}</p>
          <h1 className="accomplishment">{entry?.action ?? goal.puttingOff}</h1>
          {entry?.durationSeconds != null && (
            <div className="time-reflection">
              <p className="time-reflection__duration">Completed in {formatDuration(entry.durationSeconds)}</p>
              <p className="hint">Notice your pace. Would you keep it steady or try a little faster next time?</p>
            </div>
          )}
          {proof?.completionNumber === goal.completed.length && (
            <p className="hint" role="status">{proofLabel[proof.verdict]}</p>
          )}
        </div>

        <RankMoment
          key={graduated ? "adamantium" : completion.creditPlay}
          previousWorkdays={completion.previousWorkdays}
          previousRank={completion.previousRank}
          currentRank={rank}
          workdays={completion.workdays}
          credited={completion.credited}
          finishedGoalsBefore={completion.finishedGoalsBefore}
          finishedGoals={graduated ? finishedGoals : completion.finishedGoalsBefore}
          play={play}
          finishedExample={finishedExample}
          onKeepUsing={onKeepUsing}
          onFinishHere={onFinishHere}
        />
      </div>

      <div className="action-footer">
        {graduated ? (
          <div className="stack">
            <button type="button" className="paper-btn" onClick={onKeepUsing}>Keep using the app</button>
            <button type="button" className="paper-btn" onClick={onFinishHere}>
              Finish here
            </button>
          </div>
        ) : goalDone ? (
          <PrimaryButton onClick={onStartSomethingElse}>Start something else</PrimaryButton>
        ) : (
          <div className="stack">
            <PrimaryButton onClick={onKeepGoing}>Keep going</PrimaryButton>
            <button type="button" className="secondary-btn" onClick={onDoneForToday}>
              I’m done for today
            </button>
            <button type="button" className="quiet-btn" onClick={onFinishGoal}>
              I finished this goal
            </button>
          </div>
        )}
      </div>

    </div>
  );
}
