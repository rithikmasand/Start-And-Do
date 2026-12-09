"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PrimaryButton } from "@/components/PrimaryButton";
import type { Goal } from "@/lib/flow";
import { normalizeUrl } from "@/lib/suggestions";

type DoScreenProps = {
  goal: Goal;
  onEdit: (patch: Partial<Pick<Goal, "finishLine" | "currentAction" | "doneWhen" | "link">>) => void;
  onShrink: () => void;
  onDone: () => void;
  onReset: () => void;
};

export function DoScreen({ goal, onEdit, onShrink, onDone, onReset }: DoScreenProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState(goal.link);
  const [linkError, setLinkError] = useState("");
  const [swap, setSwap] = useState<"in" | "out">("in");
  const [live, setLive] = useState("");
  const swapTimer = useRef<number | null>(null);
  const actionRef = useRef<HTMLTextAreaElement>(null);
  const finishRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    for (const node of [actionRef.current, finishRef.current, doneRef.current]) {
      if (!node) continue;
      node.style.height = "0px";
      node.style.height = `${node.scrollHeight}px`;
    }
  }, [goal.currentAction, goal.finishLine, goal.doneWhen]);

  function shrink() {
    if (swap === "out") return;
    setSwap("out");
    swapTimer.current = window.setTimeout(() => {
      onShrink();
      setLive("Action made smaller.");
      requestAnimationFrame(() => setSwap("in"));
    }, 110);
  }

  function saveLink() {
    const next = normalizeUrl(linkDraft);
    if (!next) {
      setLinkError("Use a web address, like https://docs.google.com/...");
      return;
    }
    onEdit({ link: next });
    setLinkError("");
    setLinkOpen(false);
  }

  const canDone = goal.currentAction.trim().length > 0 && goal.finishLine.trim().length > 0;

  return (
    <div className="screen-stack">
      <header className="topbar">
        <p className="wordmark">Start and Do</p>
      </header>

      <section className="panel action-panel">
        <label className="field-label" htmlFor="finish-line">
          Finish line
        </label>
        <textarea
          id="finish-line"
          ref={finishRef}
          className="line-input"
          rows={1}
          value={goal.finishLine}
          aria-label="Finish line"
          onChange={(event) => onEdit({ finishLine: event.target.value })}
        />

        <div className={`action-swap ${swap === "out" ? "is-out" : ""}`}>
          <label className="field-label field-label-strong" htmlFor="action">
            Do this
          </label>
          <textarea
            id="action"
            ref={actionRef}
            className="hero-input"
            rows={2}
            value={goal.currentAction}
            aria-label="Your action"
            onChange={(event) => onEdit({ currentAction: event.target.value })}
          />

          <label className="field-label" htmlFor="done-when">
            Done when
          </label>
          <textarea
            id="done-when"
            ref={doneRef}
            className="line-input"
            rows={1}
            value={goal.doneWhen}
            aria-label="Completion condition"
            onChange={(event) => onEdit({ doneWhen: event.target.value })}
          />
        </div>

        {goal.link && !linkOpen ? (
          <p className="hint">Link saved. Open it when you’re ready to work.</p>
        ) : null}

        {linkOpen ? (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              saveLink();
            }}
          >
            <label className="field-label" htmlFor="work-link">
              Link to your work
            </label>
            <input
              id="work-link"
              className="ask-input"
              inputMode="url"
              autoComplete="off"
              placeholder="https://"
              value={linkDraft}
              onChange={(event) => {
                setLinkDraft(event.target.value);
                setLinkError("");
              }}
            />
            {linkError ? <p className="form-error">{linkError}</p> : null}
            <div className="split">
              <button type="submit" className="secondary-btn">
                Save link
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setLinkOpen(false);
                  setLinkError("");
                  setLinkDraft(goal.link);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setLinkDraft(goal.link);
              setLinkOpen(true);
            }}
          >
            {goal.link ? "Change link" : "Add a link to my work"}
          </button>
        )}
      </section>

      <div className="stack">
        {goal.link ? (
          <a className="paper-btn" href={goal.link} target="_blank" rel="noopener noreferrer">
            Open my work
          </a>
        ) : null}
        <PrimaryButton onClick={onDone} disabled={!canDone}>
          Done
        </PrimaryButton>
        <button type="button" className="secondary-btn" onClick={shrink}>
          Make it smaller
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        {live} {swap === "in" ? goal.currentAction : ""}
      </p>

      <button type="button" className="reset-btn" onClick={onReset}>
        Reset this practice
      </button>
    </div>
  );
}
