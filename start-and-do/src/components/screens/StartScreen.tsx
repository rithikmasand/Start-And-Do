"use client";

import Link from "next/link";
import { proofLabel, type ProofReceipt } from "@/lib/progress";
import { RankBadge } from "@/components/RankBadge";
import { RANK_LADDER, type RankState } from "@/lib/ranks";
import { PrimaryButton } from "@/components/PrimaryButton";
import { PREVIEW_WORKDAYS, type Goal, type PreviewId } from "@/lib/flow";

type StartScreenProps = {
  preview?: PreviewId;
  rank: RankState;
  goals: Goal[];
  proofResults: Record<string, ProofReceipt>;
  onCreate: () => void;
  onPreview: (preview: PreviewId) => void;
  onResume: (goalId: string) => void;
  onReset?: () => void;
};

const PREVIEWS: { id: PreviewId; label: string }[] = [
  { id: "bronze", label: "First workday" },
  { id: "regular", label: "Regular day" },
  { id: "gold", label: "Unlock Gold" },
  { id: "adamantium", label: "Unlock Adamantium" },
];

export function StartScreen({ preview, rank, goals, proofResults, onCreate, onPreview, onResume, onReset }: StartScreenProps) {
  const pending = goals.filter((goal) => goal.status !== "finished");
  return (
    <div className="screen-stack">
      <h1 className="accomplishment">To-Do</h1>
      {pending.length ? (
        <section className="saved-grid" aria-label="Pending goals">
          {pending.map((goal) => (
            <article key={goal.id} className="saved-card">
              <h2 className="saved-title">{goal.puttingOff}</h2>
              {proofResults[goal.id] && <p className="hint">{proofLabel[proofResults[goal.id].verdict]}</p>}
              <button type="button" className="secondary-btn" onClick={() => onResume(goal.id)}>Resume</button>
            </article>
          ))}
        </section>
      ) : <p className="panel hint">Your pending goals will show up here.</p>}
      <PrimaryButton onClick={onCreate}>Start a goal</PrimaryButton>
      <details className="preview-box">
        <summary>Rank ladder</summary>
        <div className="ladder" aria-label="Rank thresholds">
          {RANK_LADDER.map((tier) => (
            <div className="ladder-tier" key={tier.id} data-current={rank.id === tier.id ? "true" : undefined}>
              <RankBadge id={tier.id} size="sm" />
              <div><span>{tier.name}</span><small>{tier.at} {tier.at === 1 ? "day" : "days"}</small></div>
            </div>
          ))}
        </div>
      </details>
      {preview ? (
        <details className="preview-box">
          <summary>Try another rank preview</summary>
          <p className="hint">Sample progress starts at {PREVIEW_WORKDAYS[preview]} workdays. Switching resets this practice session.</p>
          <div className="chip-row" aria-label="Practice ranks">
            {PREVIEWS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={preview === item.id}
                onClick={() => { if (preview !== item.id) onPreview(item.id); }}>
                {item.label}
              </button>
            ))}
          </div>
          {!!goals.length && <button type="button" className="reset-btn" onClick={onReset}>Reset this practice</button>}
        </details>
      ) : <Link className="preview-label rank-demo-link" href="/preview">Try a rank demo</Link>}
      {preview && <Link className="preview-label rank-demo-link" href="/">Back to saved progress</Link>}
    </div>
  );
}
