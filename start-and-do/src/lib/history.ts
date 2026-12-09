export type CompletedAction = {
  goalId: string;
  completionNumber: number;
  action: string;
  goal: string;
  startedAt: string | null;
  completedAt: string | null;
  durationSeconds: number | null;
  verdict: "matches" | "unclear" | null;
};

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });

export function completionDate(value: string) {
  return dayFormat.format(new Date(value));
}

export function completionTime(value: string) {
  return timeFormat.format(new Date(value));
}

export function formatDuration(seconds: number): string {
  const duration = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(duration / 3600);
  const minutes = Math.floor(duration % 3600 / 60);
  const remainder = duration % 60;
  if (hours) return `${hours}h ${minutes}m ${remainder}s`;
  if (minutes) return `${minutes}m ${remainder}s`;
  return `${remainder}s`;
}

const sampleData = [
  ["Outline the introduction", "Finish my lab report", "2026-12-08T13:07:00Z", 1120, "matches"],
  ["Reviewed two practice questions", "Prepare for my A Levels", "2026-12-08T11:52:00Z", 860, null],
  ["Export the project thumbnail", "Update my portfolio", "2026-12-07T12:10:00Z", 485, "matches"],
] as const;

export const sampleHistory: CompletedAction[] = sampleData.map(([action, goal, completedAt, durationSeconds, verdict], index) => ({
  goalId: `example-${index + 1}`, completionNumber: 1, action, goal, completedAt, durationSeconds, verdict,
  startedAt: new Date(Date.parse(completedAt) - durationSeconds * 1000).toISOString(),
}));
