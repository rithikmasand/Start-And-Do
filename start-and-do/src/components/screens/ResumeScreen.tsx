"use client";

import { PrimaryButton } from "@/components/PrimaryButton";
import { RankBadge } from "@/components/RankBadge";
import type { Goal } from "@/lib/flow";
import { workdayLabel, type RankState } from "@/lib/ranks";

type ResumeScreenProps = {
  goal: Goal;
  rank: RankState;
  workdayCount: number;
  onResume: () => void;
  onPickDifferent: () => void;
  onReset: () => void;
};

export function ResumeScreen({ goal, rank, workdayCount, onResume, onPickDifferent, onReset }: ResumeScreenProps) {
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

      <p className="kicker">Saved next action</p>
      <h1 className="accomplishment">{goal.currentAction}</h1>
      <p className="hint">Finish line: {goal.finishLine}</p>
      <p className="hint">Done when {goal.doneWhen.charAt(0).toLowerCase() + goal.doneWhen.slice(1)}</p>

      <div className="stack">
        <PrimaryButton onClick={onResume}>Resume</PrimaryButton>
        <button type="button" className="secondary-btn" onClick={onPickDifferent}>
          Pick a different task
        </button>
      </div>

      <button type="button" className="reset-btn" onClick={onReset}>
        Reset this practice
      </button>
    </div>
  );
}
