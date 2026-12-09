import { addWorkday, rankFor, seedWorkdays } from "@/lib/ranks";
import { shrinkFrom, suggestNext, suggestStart } from "@/lib/suggestions";

export type PreviewId = "gold" | "regular" | "adamantium";

export const PREVIEW_WORKDAYS: Record<PreviewId, number> = {
  gold: 20,
  regular: 10,
  adamantium: 249,
};

export type GoalStatus = "active" | "paused" | "finished";

export type Goal = {
  id: string;
  puttingOff: string;
  finishLine: string;
  link: string;
  status: GoalStatus;
  completed: string[];
  currentAction: string;
  doneWhen: string;
  shrinkRoot: string;
  shrinkStep: number;
};

export type CreditPlay = "rank-up" | "regular" | "static";

export type Completion = {
  goalId: string;
  action: string;
  previousWorkdays: number;
  workdays: number;
  finishedGoalsBefore: number;
  credited: boolean;
  goalFinished: boolean;
  finishLine: string;
  creditPlay: CreditPlay;
  adamantiumUnlock: boolean;
};

export type Screen = "start" | "do" | "complete" | "resume" | "close";

export type AppState = {
  preview: PreviewId;
  seeded: boolean;
  screen: Screen;
  draft: string;
  goals: Goal[];
  activeGoalId: string | null;
  workdays: string[];
  completion: Completion | null;
  nextGoalNumber: number;
};

export type AppAction =
  | { type: "seed" }
  | { type: "set-preview"; preview: PreviewId }
  | { type: "draft"; value: string }
  | { type: "begin" }
  | { type: "edit-goal"; patch: GoalPatch }
  | { type: "shrink" }
  | { type: "done" }
  | { type: "keep-going" }
  | { type: "done-for-today" }
  | { type: "finish-goal" }
  | { type: "resume"; goalId: string }
  | { type: "pick-different" }
  | { type: "start-something-else" }
  | { type: "keep-using" }
  | { type: "finish-here" }
  | { type: "reset" };

type GoalPatch = Partial<Pick<Goal, "finishLine" | "currentAction" | "doneWhen" | "link">>;

export function initialState(): AppState {
  return {
    preview: "gold",
    seeded: false,
    screen: "start",
    draft: "",
    goals: [],
    activeGoalId: null,
    workdays: [],
    completion: null,
    nextGoalNumber: 1,
  };
}

export function finishedCount(state: AppState): number {
  return state.goals.filter((goal) => goal.status === "finished").length;
}

export function activeGoal(state: AppState): Goal | null {
  return state.goals.find((goal) => goal.id === state.activeGoalId) ?? null;
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "seed":
      if (state.seeded) return state;
      return { ...blankPreview(state.preview), seeded: true };
    case "set-preview":
      return { ...blankPreview(action.preview), seeded: true };
    case "reset":
      return { ...blankPreview(state.preview), seeded: true };
    case "draft":
      return { ...state, draft: action.value };
    case "begin": {
      const puttingOff = state.draft.trim();
      if (!puttingOff) return state;
      const suggestion = suggestStart(puttingOff);
      const goal: Goal = {
        id: `goal-${state.nextGoalNumber}`,
        puttingOff,
        finishLine: suggestion.finishLine,
        link: "",
        status: "active",
        completed: [],
        currentAction: suggestion.action,
        doneWhen: suggestion.doneWhen,
        shrinkRoot: suggestion.action,
        shrinkStep: 0,
      };
      return {
        ...state,
        draft: "",
        goals: [...pauseOthers(state.goals, goal.id), goal],
        activeGoalId: goal.id,
        screen: "do",
        completion: null,
        nextGoalNumber: state.nextGoalNumber + 1,
      };
    }
    case "edit-goal":
      return mapActive(state, (goal) => {
        const next = { ...goal, ...action.patch };
        if (action.patch.currentAction !== undefined && action.patch.currentAction !== goal.currentAction) {
          next.shrinkRoot = action.patch.currentAction;
          next.shrinkStep = 0;
        }
        return next;
      });
    case "shrink":
      return mapActive(state, (goal) => {
        const shrinkStep = goal.shrinkStep + 1;
        const shrunk = shrinkFrom(goal.shrinkRoot, shrinkStep);
        return {
          ...goal,
          shrinkStep,
          currentAction: shrunk.action,
          doneWhen: shrunk.doneWhen,
        };
      });
    case "done": {
      const goal = activeGoal(state);
      if (!goal || !goal.currentAction.trim()) return state;
      const { dates, credited } = addWorkday(state.workdays);
      const finishedGoalsBefore = finishedCount(state);
      const previousWorkdays = state.workdays.length;
      const workdays = dates.length;
      const creditPlay: CreditPlay = !credited
        ? "static"
        : rankFor(previousWorkdays, finishedGoalsBefore).id !== rankFor(workdays, finishedGoalsBefore).id
          ? "rank-up"
          : "regular";
      const completed = [...goal.completed, goal.currentAction.trim()];
      const next = suggestNext({
        puttingOff: goal.puttingOff,
        finishLine: goal.finishLine,
        completedCount: completed.length,
      });
      const updated: Goal = {
        ...goal,
        status: "active",
        completed,
        currentAction: next.action,
        doneWhen: next.doneWhen,
        shrinkRoot: next.action,
        shrinkStep: 0,
      };
      return {
        ...state,
        workdays: dates,
        goals: state.goals.map((item) => (item.id === goal.id ? updated : item)),
        screen: "complete",
        completion: {
          goalId: goal.id,
          action: goal.currentAction.trim(),
          previousWorkdays,
          workdays,
          finishedGoalsBefore,
          credited,
          goalFinished: false,
          finishLine: goal.finishLine,
          creditPlay,
          adamantiumUnlock: false,
        },
      };
    }
    case "keep-going": {
      const goal = activeGoal(state);
      if (!goal || goal.status === "finished") return state;
      return { ...state, screen: "do" };
    }
    case "done-for-today":
      return {
        ...mapActive(state, (goal) => ({ ...goal, status: "paused" })),
        screen: "resume",
      };
    case "finish-goal": {
      const goal = activeGoal(state);
      if (!goal || goal.status === "finished" || !state.completion) return state;
      const goals = state.goals.map((item) =>
        item.id === goal.id ? { ...item, status: "finished" as const } : item,
      );
      const workdays = state.workdays.length;
      const before = finishedCount(state);
      const after = goals.filter((item) => item.status === "finished").length;
      const adamantiumUnlock =
        rankFor(workdays, before).id !== "adamantium" && rankFor(workdays, after).id === "adamantium";
      return {
        ...state,
        goals,
        completion: {
          ...state.completion,
          goalFinished: true,
          finishLine: goal.finishLine,
          adamantiumUnlock,
        },
      };
    }
    case "resume": {
      const goal = state.goals.find((item) => item.id === action.goalId);
      if (!goal || goal.status === "finished") return state;
      return {
        ...state,
        activeGoalId: goal.id,
        screen: "do",
        completion: null,
        goals: state.goals.map((item) => {
          if (item.id === goal.id) return { ...item, status: "active" };
          if (item.status === "active") return { ...item, status: "paused" };
          return item;
        }),
      };
    }
    case "pick-different":
    case "start-something-else":
    case "keep-using":
      return {
        ...state,
        screen: "start",
        activeGoalId: null,
        completion: null,
        goals: state.goals.map((goal) =>
          goal.status === "active" ? { ...goal, status: "paused" } : goal,
        ),
      };
    case "finish-here":
      return { ...state, screen: "close" };
    default:
      return state;
  }
}

function blankPreview(preview: PreviewId): AppState {
  return {
    preview,
    seeded: false,
    screen: "start",
    draft: "",
    goals: [],
    activeGoalId: null,
    workdays: seedWorkdays(PREVIEW_WORKDAYS[preview]),
    completion: null,
    nextGoalNumber: 1,
  };
}

function pauseOthers(goals: Goal[], keepId: string): Goal[] {
  return goals.map((goal) => {
    if (goal.id === keepId || goal.status === "finished") return goal;
    return { ...goal, status: "paused" };
  });
}

function mapActive(state: AppState, update: (goal: Goal) => Goal): AppState {
  const goal = activeGoal(state);
  if (!goal) return state;
  return {
    ...state,
    goals: state.goals.map((item) => (item.id === goal.id ? update(goal) : item)),
  };
}
