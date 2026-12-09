"use client";

import { useEffect, useRef, useState } from "react";
import { blankActivityDay, previewActivity, type ActivityCalendar } from "@/lib/activity";
import { sampleHistory, type CompletedAction } from "@/lib/history";
import { requestSuggestion, type SuggestionMove } from "@/lib/ai";
import { activeGoal, initialState, reducer, type AppAction, type AppState } from "@/lib/flow";
import { browserTimezone, ProgressError, requestProgress, requestReflection, snapshotOf, type Progress, type ProgressUpdate, type ProofReceipt, type DailyProgress } from "@/lib/progress";
import { localDateKey, type RankState } from "@/lib/ranks";

type SaveProblem = { message: string; retry: () => void; reload?: boolean };

export function useProgress(practice: boolean) {
  const [state, setState] = useState(() => initialState(practice ? "gold" : "bronze"));
  const [activity, setActivity] = useState<ActivityCalendar | null>(null);
  const [demoToday, setDemoToday] = useState<string | null>(null);
  const [history, setHistory] = useState<CompletedAction[]>(practice ? sampleHistory : []);
  const practiceStarts = useRef<Map<string, { started: number; activeSince: number | null; elapsed: number }>>(new Map());
  const [proofResults, setProofResults] = useState<Record<string, ProofReceipt>>({});
  const [daily, setDaily] = useState<DailyProgress | null>(null);
  const [graceDenied, setGraceDenied] = useState(false);
  const [rank, setRank] = useState<RankState | null>(null);
  const [loading, setLoading] = useState(!practice);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const latest = useRef(state);
  const revision = useRef(0);
  const lastSaved = useRef("");
  const started = useRef(false);
  const reading = useRef(false);
  const loadedDay = useRef<string | null>(null);
  const locked = useRef(false);
  const failed = useRef(false);
  const queued = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function replace(next: AppState) {
    latest.current = next;
    setState(next);
  }

  function applyProgress(result: Progress) {
    setRank(result.rank);
    setProofResults(result.proofResults ?? {});
    setHistory(result.history ?? []);
    setActivity(result.activity);
    setDaily(result.daily);
    setGraceDenied(result.transition?.graceDenied ?? false);
    loadedDay.current = result.daily.date;
  }

  async function load() {
    if (reading.current) return;
    reading.current = true;
    setProblem(null);
    setLoading(true);
    try {
      const result = await requestProgress();
      const { goals, activeGoalId, nextGoalNumber, closed } = result.snapshot;
      const selected = goals.find((goal) => goal.id === activeGoalId);
      revision.current = result.revision;
      lastSaved.current = JSON.stringify(result.snapshot);
      applyProgress(result);
      replace({
        ...latest.current, goals, activeGoalId, nextGoalNumber, workdays: result.workdays,
        screen: closed ? "close" : selected && selected.status !== "finished" ? "resume" : "start",
        completion: null,
      });
    } catch (error) {
      setProblem({ message: messageFor(error), retry: load });
    } finally {
      reading.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!practice && !started.current) {
      started.current = true;
      void load();
    }
    if (practice) {
      setDemoToday(localDateKey(new Date()));
      return;
    }
    const refreshDay = () => {
      if (!document.hidden && loadedDay.current && loadedDay.current !== localDateKey(new Date())
          && !locked.current && !failed.current && timer.current === null) void load();
    };
    document.addEventListener("visibilitychange", refreshDay);
    window.addEventListener("focus", refreshDay);
    const interval = window.setInterval(refreshDay, 30_000);
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshDay);
      window.removeEventListener("focus", refreshDay);
    };
  }, [practice]);

  function flushEdits() {
    if (practice || timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    enqueue();
  }

  function dispatch(action: AppAction) {
    if (practice || action.type === "draft") {
      const current = latest.current;
      const next = reducer(current, action);
      if (practice) trackPractice(current, next, action);
      replace(next);
      return;
    }
    if (locked.current || failed.current) return;
    if (action.type === "edit-goal") {
      replace(reducer(latest.current, action));
      if (timer.current !== null) clearTimeout(timer.current);
      setSaving(true);
      timer.current = setTimeout(flushEdits, 350);
      return;
    }
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    locked.current = true;
    setPending(true);
    enqueue(action);
  }

  function enqueue(action?: AppAction) {
    queued.current = queued.current.then(async () => {
      if (failed.current) return;
      const current = latest.current;
      const next = action ? reducer(current, action) : current;
      const snapshot = snapshotOf(next);
      const serialized = JSON.stringify(snapshot);
      const startTiming = beginsTiming(action) && next.screen === "do";
      if (serialized === lastSaved.current && !startTiming) {
        if (action) replace(next);
        if (timer.current === null) setSaving(false);
        return;
      }

      const previousGoal = current.goals.find((goal) => goal.id === current.activeGoalId);
      const nextGoal = next.goals.find((goal) => goal.id === next.activeGoalId);
      const completedGoalId = previousGoal && nextGoal && previousGoal.id === nextGoal.id
        && nextGoal.completed.length > previousGoal.completed.length ? nextGoal.id : null;
      const update: ProgressUpdate = {
        snapshot, revision: revision.current, operationId: crypto.randomUUID(),
        timezone: browserTimezone(),
        completedGoalId,
        startTiming,
        proofReview: action?.type === "done" || action?.type === "finish-goal" ? action.proofReview : undefined,
        graceReview: action?.type === "done-for-today" ? action.graceReview : undefined,
      };

      let inFlight = false;
      async function persist() {
        if (inFlight) return;
        inFlight = true;
        setSaving(true);
        try {
          const result = await requestProgress(update);
          revision.current = result.revision;
          lastSaved.current = serialized;
          applyProgress(result);
          if (action) replace(applyServerProgress(next, action, result, completedGoalId !== null));
          else if (latest.current.workdays !== result.workdays) {
            replace({ ...latest.current, workdays: result.workdays });
          }
          failed.current = false;
          setProblem(null);
          if (!action && JSON.stringify(snapshotOf(latest.current)) !== serialized && timer.current === null) enqueue();
        } catch (error) {
          failed.current = true;
          setProblem({
            message: messageFor(error),
            reload: error instanceof ProgressError && error.reload,
            retry: () => { void persist(); },
          });
        } finally {
          inFlight = false;
          setSaving(timer.current !== null);
        }
      }

      await persist();
    }).finally(() => {
      if (action) {
        locked.current = false;
        setPending(false);
      }
    });
  }

  function trackPractice(current: AppState, next: AppState, action: AppAction) {
    if (action.type === "reset" || action.type === "set-preview") {
      practiceStarts.current.clear();
      setHistory(sampleHistory);
      return;
    }

    const previousGoal = activeGoal(current);
    const goal = activeGoal(next);
    const now = Date.now();
    const timers = practiceStarts.current;
    const previousTimer = previousGoal ? timers.get(previousGoal.id) : undefined;
    if (previousTimer && previousTimer.activeSince !== null
        && (next.screen !== "do" || previousGoal?.id !== goal?.id)) {
      previousTimer.elapsed += Math.max(0, now - previousTimer.activeSince);
      previousTimer.activeSince = null;
    }
    if (goal && beginsTiming(action) && next.screen === "do") {
      const existing = timers.get(goal.id);
      if (existing && existing.activeSince === null) existing.activeSince = now;
      if (!existing) timers.set(goal.id, { started: now, activeSince: now, elapsed: 0 });
    }
    if (!goal || !previousGoal || goal.id !== previousGoal.id || goal.completed.length === previousGoal.completed.length) return;

    const measured = timers.get(goal.id);
    const entry: CompletedAction = {
      goalId: goal.id, completionNumber: goal.completed.length,
      action: goal.completed[goal.completed.length - 1], goal: goal.puttingOff,
      startedAt: measured ? new Date(measured.started).toISOString() : null,
      completedAt: new Date(now).toISOString(),
      durationSeconds: measured ? Math.floor(measured.elapsed / 1000) : null,
      verdict: null,
    };
    timers.delete(goal.id);
    setHistory((existing) => [entry, ...existing]);
  }

  async function suggest(move: SuggestionMove) {
    const goal = activeGoal(latest.current);
    if (!goal || latest.current.screen !== "do") return;
    const step = practice ? null : await requestSuggestion({
      goalId: goal.id, goal: goal.puttingOff, currentStep: goal.currentAction, move,
    });
    if (latest.current.screen !== "do" || activeGoal(latest.current) !== goal) return;
    dispatch(move === "smaller"
      ? { type: "shrink", step: step ?? undefined }
      : { type: "suggest-step", step: step ?? undefined, next: move === "next" });
  }

  async function reflect(date: string, note: string) {
    const saved = await requestReflection(date, note);
    setActivity((current) => {
      if (!current || !date.startsWith(String(current.year))) return current;
      const previous = current.days.find((item) => item.date === date) ?? blankActivityDay(date);
      return { ...current, days: [...current.days.filter((item) => item.date !== date), { ...previous, note: saved }] };
    });
    return saved;
  }

  const visibleActivity = practice && demoToday ? previewActivity(demoToday, state.workdays, history) : activity;
  return {
    state, rank, daily, graceDenied, proofResults, history, activity: visibleActivity,
    today: daily?.date ?? demoToday, loading, pending, saving, problem, dispatch, flushEdits, suggest, reflect,
  };
}

function beginsTiming(action?: AppAction) {
  return action?.type === "begin" || action?.type === "resume" || action?.type === "keep-going" || action?.type === "resume-timing";
}

function messageFor(error: unknown) {
  return error instanceof ProgressError ? error.message : "Something went wrong saving progress.";
}

function applyServerProgress(state: AppState, action: AppAction, result: Progress, recordedWork: boolean): AppState {
  const next = { ...state, workdays: result.workdays };
  const { transition, rank } = result;
  const { completion } = next;
  if (!transition || !completion) return next;
  const unlocked = transition.previousRank.id !== rank.id;
  if (recordedWork) {
    next.completion = {
      ...completion,
      previousRank: transition.previousRank,
      previousWorkdays: transition.previousRank.workdays,
      workdays: rank.workdays,
      finishedGoalsBefore: transition.finishedGoalsBefore,
      credited: transition.credited,
      creditPlay: unlocked ? "rank-up" : transition.credited ? "regular" : "static",
      adamantiumUnlock: unlocked && rank.id === "adamantium",
    };
  }
  if (action.type === "finish-goal" && !recordedWork) {
    next.completion = {
      ...completion,
      previousRank: unlocked ? transition.previousRank : completion.previousRank,
      adamantiumUnlock: unlocked && rank.id === "adamantium",
    };
  }
  return next;
}
