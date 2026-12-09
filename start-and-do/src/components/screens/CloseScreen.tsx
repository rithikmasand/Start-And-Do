"use client";

import { RankBadge } from "@/components/RankBadge";
import { workdayLabel } from "@/lib/ranks";

type CloseScreenProps = {
  workdayCount: number;
  example: string | null;
  onBack: () => void;
};

export function CloseScreen({ workdayCount, example, onBack }: CloseScreenProps) {
  return (
    <div className="screen-stack">
      <header className="topbar">
        <p className="wordmark">Start and Do</p>
      </header>
      <RankBadge id="adamantium" />
      <h1 className="accomplishment">You can stop here.</h1>
      <p>{workdayLabel(workdayCount)}. The practice session is still in this tab if you want it.</p>
      {example ? <p>Finished goal: {example}</p> : null}
      <button type="button" className="secondary-btn" onClick={onBack}>
        Back to the app
      </button>
    </div>
  );
}
