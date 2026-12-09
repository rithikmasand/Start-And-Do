import type { ActivityCalendar } from "@/lib/activity";
import type { CompletedAction } from "@/lib/history";
import type { AppState, Goal } from "@/lib/flow";
import type { RankState } from "@/lib/ranks";

export type Snapshot = {
  goals: Goal[];
  activeGoalId: string | null;
  nextGoalNumber: number;
  closed: boolean;
};

export type ProofVerdict = "matches" | "unclear";
export type ProofReceipt = { completionNumber: number; verdict: ProofVerdict };

export const proofLabel: Record<ProofVerdict, string> = {
  matches: "Proof matches this step.",
  unclear: "Couldn’t confirm from this upload.",
};

export type DailyProgress = {
  date: string;
  streakDays: number;
  status: "open" | "credited" | "effort";
  reset: boolean;
  canUseGrace: boolean;
  proofRequired: string[];
};

export function browserTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export type Progress = {
  snapshot: Snapshot;
  revision: number;
  workdays: string[];
  rank: RankState;
  proofResults: Record<string, ProofReceipt>;
  history: CompletedAction[];
  activity: ActivityCalendar;
  daily: DailyProgress;
  transition: { graceDenied?: boolean; previousRank: RankState; finishedGoalsBefore: number; credited: boolean } | null;
};

export type ProgressUpdate = {
  snapshot: Snapshot;
  revision: number;
  operationId: string;
  timezone: string;
  completedGoalId: string | null;
  proofReview?: string;
  graceReview?: string;
  startTiming?: boolean;
};

export function snapshotOf(state: AppState): Snapshot {
  return {
    goals: state.goals,
    activeGoalId: state.activeGoalId,
    nextGoalNumber: state.nextGoalNumber,
    closed: state.screen === "close",
  };
}

export class ProgressError extends Error {
  constructor(message: string, readonly reload = false) {
    super(message);
  }
}

export async function requestProgress(update?: ProgressUpdate): Promise<Progress> {
  let response: Response;
  try {
    const url = update ? "/api/progress" : `/api/progress?timezone=${encodeURIComponent(browserTimezone())}`;
    response = await fetch(url, update ? {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
      cache: "no-store",
    } : { cache: "no-store" });
  } catch {
    throw new ProgressError("Couldn’t reach the saved-progress server.");
  }
  if (!response.ok) {
    if (response.status === 409) {
      const { detail } = await response.json().catch(() => ({}));
      throw new ProgressError(typeof detail === "string" ? detail : "Progress changed. Reload and try again.", true);
    }
    if (response.status === 401) throw new ProgressError("Your browser session expired.", true);
    throw new ProgressError(update ? "Couldn’t save your progress." : "Couldn’t load your saved progress.");
  }
  return response.json();
}

export async function requestReflection(date: string, note: string): Promise<string> {
  const response = await fetch("/api/progress/reflection", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day: date, note, timezone: browserTimezone() }),
  });
  if (!response.ok) throw new ProgressError("Couldn’t save your reflection.");
  const result = await response.json();
  return result.note;
}
