"use client";

import { PrimaryButton } from "@/components/PrimaryButton";
import { RankMoment } from "@/components/RankMoment";
import type { Completion, Goal } from "@/lib/flow";

type CompleteScreenProps = {
  completion: Completion;
  goal: Goal;
  finishedGoals: number;
  onKeepGoing: () => void;
  onDoneForToday: () => void;
  onFinishGoal: () => void;
  onKeepUsing: () => void;
  onFinishHere: () => void;
  onStartSomethingElse: () => void;
};

export function CompleteScreen({
  completion,
  goal,
  finishedGoals,
  onKeepGoing,
  onDoneForToday,
  onFinishGoal,
  onKeepUsing,
  onFinishHere,
  onStartSomethingElse,
}: CompleteScreenProps) {
  const play = completion.adamantiumUnlock ? "adamantium" : completion.creditPlay;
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
          <p className="kicker">You did this</p>
          <h1 className="accomplishment">{completion.action}</h1>
        </div>

        {goalDone ? (
          <div>
            <p className="kicker">Goal finished</p>
            <p className="finish-line-read">{completion.finishLine}</p>
          </div>
        ) : null}

        <RankMoment
          key={graduated ? "adamantium" : completion.creditPlay}
          previousWorkdays={completion.previousWorkdays}
          workdays={completion.workdays}
          finishedGoalsBefore={completion.finishedGoalsBefore}
          finishedGoals={graduated ? finishedGoals : completion.finishedGoalsBefore}
          play={play}
          finishedExample={goalDone ? completion.finishLine : null}
        />

        {!goalDone ? (
          <div className="next-block">
            <p className="kicker">Next</p>
            <p className="next-action">{goal.currentAction}</p>
          </div>
        ) : null}
      </div>

      <div className="action-footer">
        {graduated ? (
          <div className="stack">
            <PrimaryButton onClick={onKeepUsing}>Keep using the app</PrimaryButton>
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
              Goal finished
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
