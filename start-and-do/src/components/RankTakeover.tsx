"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { PrimaryButton } from "@/components/PrimaryButton";
import { RankBadge } from "@/components/RankBadge";
import { workdayLabel, type RankState } from "@/lib/ranks";

const PARTICLES = Array.from({ length: 20 }, (_, index) => ({
  angle: index * 18 + (index % 3) * 3,
  distance: 5.5 + ((index * 7) % 11) * .57,
  size: 4 + ((index * 3) % 9),
  delay: (index % 4) * 12,
}));

type RankTakeoverProps = {
  rank: RankState;
  finishedExample: string | null;
  reducedMotion: boolean;
  onDismiss: () => void;
  onKeepUsing: () => void;
  onFinishHere: () => void;
};

export function RankTakeover({
  rank, finishedExample, reducedMotion, onDismiss, onKeepUsing, onFinishHere,
}: RankTakeoverProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const graduated = rank.id === "adamantium";

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const previousFocus = document.activeElement;
    modal.showModal();

    return () => {
      if (modal.open) modal.close();
      if (!previousFocus?.isConnected || previousFocus === document.body) {
        document.querySelector<HTMLElement>(".action-footer button")?.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (graduated || reducedMotion || closing) return;
    const timeout = window.setTimeout(() => setClosing(true), 3600);
    return () => window.clearTimeout(timeout);
  }, [closing, graduated, reducedMotion]);

  useEffect(() => {
    if (!closing) return;
    const timeout = window.setTimeout(onDismiss, reducedMotion ? 0 : 210);
    return () => window.clearTimeout(timeout);
  }, [closing, onDismiss, reducedMotion]);

  return (
    <dialog
      ref={dialog}
      className="rank-takeover"
      data-rank={rank.id}
      data-closing={closing ? "true" : undefined}
      aria-labelledby="rank-takeover-title"
      onCancel={(event) => {
        event.preventDefault();
        setClosing(true);
      }}
    >
      <div className="rank-takeover__scene">
        <div className="rank-takeover__emblem">
          {!reducedMotion && <div className="rank-takeover__effects" aria-hidden="true">
            <div className="rank-takeover__wave" />
            {PARTICLES.map(({ angle, distance, size, delay }) => (
              <i key={angle} style={{
                "--angle": `${angle}deg`,
                "--distance": `${distance}rem`,
                "--size": `${size}px`,
                "--delay": `${delay}ms`,
              } as CSSProperties} />
            ))}
          </div>}
          <RankBadge id={rank.id} sheen={!reducedMotion} />
        </div>
        <h2 id="rank-takeover-title" className="rank-takeover__title">
          {rank.name} <span>unlocked</span>
        </h2>
        <p className="rank-takeover__days">{workdayLabel(rank.workdays)}</p>
        {graduated && <div className="rank-takeover__graduation">
          {finishedExample && <p className="rank-takeover__goal"><strong>Finished goal</strong> {finishedExample}</p>}
          <p>You’ve shown determination and discipline by coming back and doing the work. Keep going.</p>
        </div>}
        <div className="rank-takeover__actions">
          {graduated ? <>
            <button type="button" className="paper-btn" onClick={onKeepUsing}>Keep using the app</button>
            <button type="button" className="paper-btn" onClick={onFinishHere}>Finish here</button>
          </> : <PrimaryButton onClick={() => setClosing(true)}>Continue</PrimaryButton>}
        </div>
      </div>
    </dialog>
  );
}
