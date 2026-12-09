"use client";

import { proofLabel, type ProofReceipt } from "@/lib/progress";
import { PrimaryButton } from "@/components/PrimaryButton";
import type { Goal } from "@/lib/flow";

type ResumeScreenProps = {
  goal: Goal;
  proof?: ProofReceipt;
  onResume: () => void;
  onPickDifferent: () => void;
  onReset?: () => void;
};

export function ResumeScreen({ goal, proof, onResume, onPickDifferent, onReset }: ResumeScreenProps) {
  return (
    <div className="screen-stack">
      <header className="topbar">
        <p className="wordmark">Start and Do</p>
      </header>

      <p className="kicker">Your pending goal</p>
      <h1 className="accomplishment">{goal.puttingOff}</h1>
      {proof && <p className="hint">{proofLabel[proof.verdict]}</p>}

      <div className="stack">
        <PrimaryButton onClick={onResume}>Resume</PrimaryButton>
        <button type="button" className="secondary-btn" onClick={onPickDifferent}>
          Pick a different goal
        </button>
      </div>

      {onReset && <button type="button" className="reset-btn" onClick={onReset}>Reset this practice</button>}
    </div>
  );
}
