"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { SuggestionMove } from "@/lib/ai";
import { ProofCheck } from "@/components/ProofCheck";
import { PrimaryButton } from "@/components/PrimaryButton";
import type { Goal } from "@/lib/flow";
import { normalizeUrl } from "@/lib/suggestions";

type DoScreenProps = {
  goal: Goal;
  onEdit: (patch: Partial<Pick<Goal, "puttingOff" | "currentAction" | "doneWhen" | "link">>) => void;
  onSuggest: (move: SuggestionMove) => Promise<void>;
  onDone: () => void;
  proofRequired: boolean;
  canUseGrace: boolean;
  onVerified?: (review: string, finished: boolean) => void;
  onEffort?: (review: string) => void;
  onTimingResume: () => void;
  onFinishGoal: () => void;
  onPickDifferent: () => void;
  onReset?: () => void;
  onCommitEdit: () => void;
};

export function DoScreen({
  goal, onEdit, onCommitEdit, onSuggest, onDone, proofRequired, canUseGrace, onVerified, onEffort, onTimingResume, onFinishGoal, onPickDifferent, onReset,
}: DoScreenProps) {
  const [proofOpen, setProofOpen] = useState(false);
  const [reviewedProof, setReviewedProof] = useState(false);
  const needsProof = proofRequired || reviewedProof;
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState(goal.link);
  const [linkError, setLinkError] = useState("");
  const [stepPending, setStepPending] = useState(false);
  const stepRef = useRef<HTMLTextAreaElement>(null);
  const showStep = goal.stepOptIn;
  const canLog = !!goal.puttingOff.trim();

  useLayoutEffect(() => {
    const node = stepRef.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${node.scrollHeight}px`;
  }, [goal.currentAction, showStep]);

  async function askForStep(move: SuggestionMove) {
    if (stepPending) return;
    setStepPending(true);
    try {
      await onSuggest(move);
    } finally {
      setStepPending(false);
    }
  }

  function saveLink() {
    const next = normalizeUrl(linkDraft);
    if (!next) {
      setLinkError("Use a web address, like https://docs.google.com/...");
      return;
    }
    onEdit({ link: next });
    onCommitEdit();
    setLinkError("");
    setLinkOpen(false);
  }

  if (proofOpen && onVerified && onEffort) {
    return (
      <div className="screen-stack">
        <header className="topbar"><p className="wordmark">Start and Do</p></header>
        <div>
          <p className="kicker">Verify your work</p>
          <h1 className="accomplishment">{goal.puttingOff}</h1>
        </div>
        <ProofCheck goalId={goal.id} canUseGrace={canUseGrace}
          onVerified={onVerified} onEffort={onEffort} onRetry={onTimingResume} onClose={(reviewed) => {
            onTimingResume();
            if (reviewed) setReviewedProof(true);
            setProofOpen(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className="screen-stack">
      <header className="topbar">
        <p className="wordmark">Start and Do</p>
      </header>

      <section className="panel action-panel">
        <p className="field-label field-label-strong">Your goal</p>
        {titleDraft === null ? <>
          <h1 className="accomplishment">{goal.puttingOff}</h1>
          <button type="button" className="text-btn" onClick={() => setTitleDraft(goal.puttingOff)}>Edit goal</button>
        </> : (
          <form className="stack" onSubmit={(event) => {
            event.preventDefault();
            if (!titleDraft.trim()) return;
            onEdit({ puttingOff: titleDraft.trim() });
            onCommitEdit();
            setTitleDraft(null);
          }}>
            <input className="ask-input" aria-label="Your goal" maxLength={240} value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)} required
            />
            <div className="split">
              <button type="submit" className="secondary-btn" disabled={!titleDraft.trim()}>Save goal</button>
              <button type="button" className="secondary-btn" onClick={() => setTitleDraft(null)}>Cancel edit</button>
            </div>
          </form>
        )}
        {linkOpen ? (
          <form className="stack" onSubmit={(event) => {
            event.preventDefault();
            saveLink();
          }}>
            <label className="field-label" htmlFor="work-link">Link to your work</label>
            <input id="work-link" className="ask-input" inputMode="url" maxLength={2000}
              autoComplete="off" placeholder="https://" value={linkDraft}
              onChange={(event) => {
                setLinkDraft(event.target.value);
                setLinkError("");
              }}
            />
            {linkError && <p className="form-error">{linkError}</p>}
            <div className="split">
              <button type="submit" className="secondary-btn">Save link</button>
              <button type="button" className="secondary-btn" onClick={() => setLinkOpen(false)}>Cancel</button>
            </div>
          </form>
        ) : (
          <button type="button" className="text-btn" onClick={() => {
            setLinkDraft(goal.link);
            setLinkError("");
            setLinkOpen(true);
          }}>
            {goal.link ? "Change work link" : "Add a link to my work"}
          </button>
        )}
      </section>

      <div className="stack">
        {goal.link && <a className="paper-btn" href={goal.link} target="_blank" rel="noopener noreferrer">Open my work</a>}
        {!needsProof && <>
          <PrimaryButton onClick={onDone} disabled={!canLog}>
            {goal.stepOptIn && goal.currentAction.trim() ? "I completed this step" : "I worked on this"}
          </PrimaryButton>
          <button type="button" className="secondary-btn" onClick={onFinishGoal} disabled={!canLog}>I finished this goal</button>
        </>}
        {onVerified && (needsProof
          ? <PrimaryButton onClick={() => setProofOpen(true)}>Verify with proof</PrimaryButton>
          : <button type="button" className="secondary-btn" onClick={() => setProofOpen(true)}>Verify with proof</button>)}
        {needsProof && <p className="hint">A passing check is needed to credit this work log today.</p>}
      </div>

      {showStep ? (
        <section className="panel optional-step">
          <label className="field-label" htmlFor="action">Optional step</label>
          <div className="action-swap">
            <textarea id="action" ref={stepRef} className="line-input" rows={1} maxLength={600}
              value={goal.currentAction} onBlur={onCommitEdit} disabled={stepPending}
              onChange={(event) => onEdit({ currentAction: event.target.value, doneWhen: "" })}
            />
          </div>
          {goal.doneWhen && <p className="hint">{goal.doneWhen}</p>}
          <button type="button" className="text-btn" disabled={stepPending}
            onClick={() => void askForStep(goal.currentAction.trim() ? "smaller" : "start")}>
            {goal.currentAction.trim() ? "Make it smaller" : "Suggest a step"}
          </button>
          {goal.completed.length > 0 && goal.currentAction.trim() && (
            <button type="button" className="text-btn" disabled={stepPending} onClick={() => void askForStep("next")}>
              Suggest a next step
            </button>
          )}
        </section>
      ) : (
        <button type="button" className="text-btn" onClick={() => void askForStep("start")} disabled={!canLog || stepPending}>Need help starting?</button>
      )}

      {stepPending && <p className="hint" role="status">Finding a step…</p>}
      <p className="sr-only" aria-live="polite">{showStep && !stepPending ? goal.currentAction : ""}</p>
      <button type="button" className="text-btn" onClick={onPickDifferent}>Pick a different goal</button>
      {onReset && <button type="button" className="reset-btn" onClick={onReset}>Reset this practice</button>}
    </div>
  );
}
