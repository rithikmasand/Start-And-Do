import type { CompletedAction } from "@/lib/history";
import { localDateKey } from "@/lib/ranks";

export type ActivityDay = {
  date: string;
  credited: boolean;
  grace: boolean;
  actions: number;
  focusSeconds: number | null;
  note: string;
};

export type ActivityCalendar = { year: number; days: ActivityDay[] };

const iso = (date: Date) => date.toISOString().slice(0, 10);
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" });

export function activityDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

export function calendarYear(year: number) {
  const start = new Date(Date.UTC(year, 0, 1));
  const firstRow = (start.getUTCDay() + 6) % 7;
  const days: { date: string; col: number; row: number }[] = [];
  const months: { label: string; col: number }[] = [];
  for (const cursor = new Date(start); cursor.getUTCFullYear() === year; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const position = firstRow + days.length;
    const col = Math.floor(position / 7) + 1;
    const row = (position % 7) + 1;
    days.push({ date: iso(cursor), col, row });
    if (cursor.getUTCDate() === 1) months.push({ label: monthFormat.format(cursor), col });
  }
  return { days, months, weeks: days.at(-1)?.col ?? 53 };
}

export function blankActivityDay(date: string): ActivityDay {
  return { date, credited: false, grace: false, actions: 0, focusSeconds: null, note: "" };
}

export function previewActivity(today: string, workdays: string[], history: CompletedAction[]): ActivityCalendar {
  const year = Number(today.slice(0, 4));
  const days = new Map<string, ActivityDay>();
  function entry(date: string) {
    if (!date.startsWith(String(year)) || date > today) return;
    if (!days.has(date)) days.set(date, blankActivityDay(date));
    return days.get(date);
  }
  for (const date of workdays) {
    const day = entry(date);
    if (day) day.credited = true;
  }
  for (const action of history) {
    if (!action.completedAt) continue;
    const day = entry(localDateKey(new Date(action.completedAt)));
    if (!day) continue;
    day.actions += 1;
    if (action.durationSeconds !== null) day.focusSeconds = (day.focusSeconds ?? 0) + action.durationSeconds;
  }
  return { year, days: [...days.values()] };
}

export function intensity(day: ActivityDay) {
  if (!day.credited && !day.actions) return 0;
  const seconds = day.focusSeconds ?? 0;
  if (seconds >= 7200) return 4;
  if (seconds >= 3600) return 3;
  if (seconds >= 1200) return 2;
  return 1;
}
