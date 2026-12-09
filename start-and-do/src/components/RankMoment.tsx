"use client";

import { useLayoutEffect, useState } from "react";
import { RankBadge } from "@/components/RankBadge";
import { progressCopy, rankFor, workdayLabel, type RankState } from "@/lib/ranks";

type Play = "rank-up" | "regular" | "static" | "adamantium";
type Phase = "hold" | "fill" | "overshoot" | "impact" | "reveal" | "done";

type RankMomentProps = {
  previousWorkdays: number;
  workdays: number;
  finishedGoalsBefore: number;
  finishedGoals: number;
  play: Play;
  finishedExample: string | null;
};

export function RankMoment({
  previousWorkdays,
  workdays,
  finishedGoalsBefore,
  finishedGoals,
  play,
  finishedExample,
}: RankMomentProps) {
  const [phase, setPhase] = useState<Phase>("hold");
  const [reduce, setReduce] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    if (reduce === null) return;
    if (reduce || play === "static") {
      setPhase("done");
      return;
    }

    setPhase("hold");

    if (play === "regular") {
      const timers = [window.setTimeout(() => setPhase("fill"), 160), window.setTimeout(() => setPhase("done"), 700)];
      return () => timers.forEach(window.clearTimeout);
    }

    if (play === "adamantium") {
      const timers = [window.setTimeout(() => setPhase("impact"), 420), window.setTimeout(() => setPhase("reveal"), 780)];
      return () => timers.forEach(window.clearTimeout);
    }

    // 1 hold previous bar, 2 accelerate to full, 3 overshoot then impact, 4 reveal next rank
    const timers = [
      window.setTimeout(() => setPhase("fill"), 280),
      window.setTimeout(() => setPhase("overshoot"), 980),
      window.setTimeout(() => setPhase("impact"), 1140),
      window.setTimeout(() => setPhase("reveal"), 1480),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [play, reduce]);

  const previous =
    play === "adamantium"
      ? rankFor(workdays, finishedGoalsBefore)
      : rankFor(previousWorkdays, finishedGoalsBefore);
  const current = rankFor(workdays, finishedGoals);
  const revealed = phase === "reveal" || phase === "done";
  const showPrevious = (play === "rank-up" || play === "adamantium") && !revealed;
  const display = showPrevious ? previous : current;
  const captionRank = showPrevious ? previous : current;
  const width = barWidth(play, phase, previous, current);
  const motion = barMotion(play, phase);
  const showCheck = play === "regular" && phase !== "hold";
  const showLocked = display.adamantiumLocked && play !== "adamantium";
  const showUnlock = revealed && play === "rank-up";
  const showGraduation = revealed && play === "adamantium";

  return (
    <section className="rank-moment" aria-label="Rank">
      <div className="rank-moment__identity">
        <RankBadge key={display.id} id={display.id} impact={phase === "impact"} reveal={phase === "reveal"} />
        <div>
          <p className="rank-moment__name">{display.name}</p>
          <p className="rank-moment__count">
            {workdayLabel(workdays)}
            {showCheck ? <span className="rank-check"> ✓</span> : null}
          </p>
        </div>
      </div>

      <div className={`rank-track ${phase === "impact" ? "is-hit" : ""}`}>
        <div key={revealed && play === "rank-up" ? "next" : "current"} className={`rank-track__fill motion-${motion}`} style={{ width }} />
      </div>

      {showUnlock ? <p className="unlock-line">{current.name} unlocked</p> : null}
      {play !== "adamantium" && progressCopy(captionRank) ? (
        <p className="rank-caption">{progressCopy(captionRank)}</p>
      ) : null}
      {showLocked ? <p className="rank-caption">Finish one goal to unlock Adamantium.</p> : null}
      {showGraduation ? (
        <div className="graduation-copy">
          <p>You’ve shown determination and discipline by coming back and doing the work. Keep going.</p>
          {finishedExample ? <p>Finished goal: {finishedExample}</p> : null}
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {showUnlock ? `${current.name} unlocked. ${workdayLabel(workdays)}.` : ""}
        {showGraduation ? `Adamantium unlocked. ${workdayLabel(workdays)}.` : ""}
        {showLocked ? "Finish one goal to unlock Adamantium." : ""}
      </p>
    </section>
  );
}

function barWidth(play: Play, phase: Phase, previous: RankState, current: RankState): string {
  if (play === "adamantium") return "100%";
  if (play === "static") return percent(current.fraction);
  if (play === "regular") {
    return phase === "hold" ? percent(previous.fraction) : percent(current.fraction);
  }
  if (phase === "hold") return percent(previous.fraction);
  if (phase === "fill" || phase === "impact") return "100%";
  if (phase === "overshoot") return "calc(100% + 14px)";
  return percent(current.fraction);
}

function barMotion(play: Play, phase: Phase): "instant" | "accelerate" | "overshoot" | "short" {
  if (play === "rank-up" && phase === "fill") return "accelerate";
  if (play === "rank-up" && (phase === "overshoot" || phase === "impact")) return "overshoot";
  if (play === "regular" && phase !== "hold") return "short";
  return "instant";
}

function percent(fraction: number): string {
  return `${Math.max(0, Math.min(1, fraction)) * 100}%`;
}
