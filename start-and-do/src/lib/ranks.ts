export const RANK_LADDER = [
  { id: "bronze", name: "Bronze", at: 1 },
  { id: "silver", name: "Silver", at: 7 },
  { id: "gold", name: "Gold", at: 21 },
  { id: "platinum", name: "Platinum", at: 45 },
  { id: "diamond", name: "Diamond", at: 75 },
  { id: "titanium", name: "Titanium", at: 120 },
  { id: "vibranium", name: "Vibranium", at: 180 },
  { id: "adamantium", name: "Adamantium", at: 250 },
] as const;

export type RankId = (typeof RANK_LADDER)[number]["id"] | "none";

export type RankState = {
  id: RankId;
  name: string;
  into: number;
  span: number;
  fraction: number;
  nextName: string | null;
  adamantiumLocked: boolean;
  workdays: number;
};

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Past local dates only, so today's first completion can still earn a credit. */
export function seedWorkdays(count: number, today = new Date()): string[] {
  const dates: string[] = [];
  for (let daysAgo = count; daysAgo >= 1; daysAgo -= 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
    dates.push(localDateKey(day));
  }
  return dates;
}

export function addWorkday(workdays: string[], today = new Date()): { dates: string[]; credited: boolean } {
  const key = localDateKey(today);
  if (workdays.includes(key)) return { dates: workdays, credited: false };
  return { dates: [...workdays, key], credited: true };
}

export function rankFor(workdays: number, finishedGoals: number): RankState {
  const goalFinished = finishedGoals > 0;
  const adamantiumLocked = workdays >= 250 && !goalFinished;

  let currentIndex = -1;
  for (let index = 0; index < RANK_LADDER.length; index += 1) {
    const rank = RANK_LADDER[index];
    if (rank.id === "adamantium" && !goalFinished) break;
    if (workdays >= rank.at) currentIndex = index;
    else break;
  }

  if (currentIndex < 0) {
    return {
      id: "none",
      name: "No rank yet",
      into: 0,
      span: 1,
      fraction: 0,
      nextName: "Bronze",
      adamantiumLocked: false,
      workdays,
    };
  }

  const current = RANK_LADDER[currentIndex];
  const next = RANK_LADDER[currentIndex + 1] ?? null;

  if (!next || current.id === "adamantium") {
    return {
      id: current.id,
      name: current.name,
      into: Math.max(0, workdays - current.at),
      span: 0,
      fraction: 1,
      nextName: null,
      adamantiumLocked: false,
      workdays,
    };
  }

  const span = next.at - current.at;
  const into = Math.min(workdays, next.at) - current.at;

  return {
    id: current.id,
    name: current.name,
    into,
    span,
    fraction: span === 0 ? 1 : into / span,
    nextName: next.name,
    adamantiumLocked,
    workdays,
  };
}

export function progressCopy(rank: RankState): string | null {
  if (!rank.nextName || rank.span === 0) return null;
  const unit = rank.span === 1 ? "workday" : "workdays";
  return `${rank.into} of ${rank.span} ${unit} toward ${rank.nextName}`;
}

export function workdayLabel(count: number): string {
  return count === 1 ? "1 workday" : `${count} workdays`;
}
