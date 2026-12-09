import { addWorkday, rankFor, seedWorkdays, type RankState } from "@/lib/ranks";
import { shrinkFrom, suggestStep, type Step } from "@/lib/suggestions";

export type PreviewId = "bronze" | "gold" | "regular" | "adamantium";

export const PREVIEW_WORKDAYS: Record<PreviewId, number> = {
  bronze: 0,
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
  stepOptIn: boolean;
};

export type CreditPlay = "rank-up" | "regular" | "static";

export type Completion = {
  goalId: string;
  previousWorkdays: number;
  previousRank?: RankState;
  workdays: number;
  finishedGoalsBefore: number;
  credited: boolean;
  goalFinished: boolean;
  creditPlay: CreditPlay;
  adamantiumUnlock: boolean;
};

export type Screen = "start" | "do" | "complete" | "resume" | "close";

export type AppState = {
  preview: PreviewId;
  screen: Screen;
  draft: string;
  goals: Goal[];
  activeGoalId: string | null;
  workdays: string[];
  completion: Completion | null;
  nextGoalNumber: number;
};

export type AppAction =
  | { type: "set-preview"; preview: PreviewId }
  | { type: "draft"; value: string }
  | { type: "begin" }
  | { type: "edit-goal"; patch: GoalPatch }
  | { type: "suggest-step"; step?: Step; next?: boolean }
  | { type: "shrink"; step?: Step }
  | { type: "done"; proofReview?: string }
  | { type: "keep-going" }
  | { type: "resume-timing" }
  | { type: "done-for-today"; graceReview?: string }
  | { type: "finish-goal"; proofReview?: string }
  | { type: "resume"; goalId: string }
  | { type: "pick-different" }
  | { type: "start-something-else" }
  | { type: "keep-using" }
  | { type: "finish-here" }
  | { type: "reset" };

type GoalPatch = Partial<Pick<Goal, "puttingOff" | "currentAction" | "doneWhen" | "link">>;

export function initialState(preview: PreviewId = "gold"): AppState {
  return blankPreview(preview);
}

export function finishedCount(state: AppState): number {
  return state.goals.filter((goal) => goal.status === "finished").length;
}

export function activeGoal(state: AppState): Goal | null {
  return state.goals.find((goal) => goal.id === state.activeGoalId) ?? null;
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "set-preview":
      return blankPreview(action.preview);
    case "reset":
      return blankPreview(state.preview);
    case "draft":
      return { ...state, draft: action.value };
    case "begin": {
      const puttingOff = state.draft.trim();
      if (!puttingOff) return state;
      const goal: Goal = {
        id: `goal-${state.nextGoalNumber}`,
        puttingOff,
        finishLine: puttingOff,
        link: "",
        status: "active",
        completed: [],
        currentAction: "",
        doneWhen: "",
        shrinkRoot: "",
        shrinkStep: 0,
        stepOptIn: false,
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
        if (action.patch.puttingOff !== undefined) next.finishLine = action.patch.puttingOff;
        if (action.patch.currentAction !== undefined && action.patch.currentAction !== goal.currentAction) {
          next.shrinkRoot = action.patch.currentAction;
          next.shrinkStep = 0;
        }
        return next;
      });
    case "suggest-step":
      return mapActive(state, (goal) => {
        if (!action.step && !action.next && goal.currentAction.trim()) return { ...goal, stepOptIn: true };
        const step = action.step ?? (action.next ? shrinkFrom(goal.currentAction, 2) : suggestStep(goal.puttingOff));
        return { ...goal, currentAction: step.action, doneWhen: step.doneWhen, shrinkRoot: step.action, shrinkStep: 0, stepOptIn: true };
      });
    case "shrink":
      return mapActive(state, (goal) => {
        const shrinkStep = goal.shrinkStep + 1;
        const shrunk = action.step ?? shrinkFrom(goal.shrinkRoot, shrinkStep);
        return {
          ...goal,
          shrinkStep,
          currentAction: shrunk.action,
          doneWhen: shrunk.doneWhen,
        };
      });
    case "done":
      return recordProgress(state, false);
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
      if (state.screen === "do") return recordProgress(state, true);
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
          previousWorkdays: adamantiumUnlock ? workdays : state.completion.previousWorkdays,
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

function recordProgress(state: AppState, finish: boolean): AppState {
  const goal = activeGoal(state);
  const title = goal?.puttingOff.trim();
  if (state.screen !== "do" || !goal || !title || goal.status === "finished") return state;

  const { dates, credited } = addWorkday(state.workdays);
  const finishedGoalsBefore = finishedCount(state);
  const previousRank = rankFor(state.workdays.length, finishedGoalsBefore);
  const rank = rankFor(dates.length, finishedGoalsBefore + Number(finish));
  const unlocked = previousRank.id !== rank.id;
  const completedGoal: Goal = {
    ...goal,
    puttingOff: title,
    finishLine: title,
    status: finish ? "finished" : "active",
    completed: [...goal.completed, finish
      ? title : goal.stepOptIn && goal.currentAction.trim() ? goal.currentAction.trim() : title],
  };

  return {
    ...state,
    goals: state.goals.map((item) => item.id === goal.id ? completedGoal : item),
    workdays: dates,
    screen: "complete",
    completion: {
      goalId: goal.id, previousWorkdays: state.workdays.length,
      workdays: dates.length, finishedGoalsBefore, credited, goalFinished: finish,
      creditPlay: unlocked ? "rank-up" : credited ? "regular" : "static",
      adamantiumUnlock: unlocked && rank.id === "adamantium",
    },
  };
}

function blankPreview(preview: PreviewId): AppState {
  return {
    preview,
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
