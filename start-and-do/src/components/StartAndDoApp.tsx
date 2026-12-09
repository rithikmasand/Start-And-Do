"use client";

import { useLayoutEffect, useReducer } from "react";
import { CloseScreen } from "@/components/screens/CloseScreen";
import { CompleteScreen } from "@/components/screens/CompleteScreen";
import { DoScreen } from "@/components/screens/DoScreen";
import { ResumeScreen } from "@/components/screens/ResumeScreen";
import { StartScreen } from "@/components/screens/StartScreen";
import { activeGoal, finishedCount, initialState, reducer } from "@/lib/flow";
import { rankFor } from "@/lib/ranks";

export function StartAndDoApp() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);

  useLayoutEffect(() => {
    dispatch({ type: "seed" });
  }, []);

  if (!state.seeded) {
    return <div className="app-bg min-h-dvh" data-screen="start" />;
  }

  const goal = activeGoal(state);
  const finished = finishedCount(state);
  const rank = rankFor(state.workdays.length, finished);

  let screen = state.screen;
  if ((screen === "do" || screen === "resume" || screen === "complete") && !goal) {
    screen = "start";
  }

  return (
    <div className="app-bg" data-screen={screen}>
      <main className={screen === "complete" ? "app-shell is-complete" : "app-shell"}>
        {screen === "start" ? (
          <StartScreen
            draft={state.draft}
            preview={state.preview}
            workdayCount={state.workdays.length}
            finishedGoals={finished}
            goals={state.goals}
            onDraft={(value) => dispatch({ type: "draft", value })}
            onStart={() => dispatch({ type: "begin" })}
            onPreview={(preview) => dispatch({ type: "set-preview", preview })}
            onResume={(goalId) => dispatch({ type: "resume", goalId })}
            onReset={() => dispatch({ type: "reset" })}
          />
        ) : null}

        {screen === "do" && goal ? (
          <DoScreen
            goal={goal}
            onEdit={(patch) => dispatch({ type: "edit-goal", patch })}
            onShrink={() => dispatch({ type: "shrink" })}
            onDone={() => dispatch({ type: "done" })}
            onReset={() => dispatch({ type: "reset" })}
          />
        ) : null}

        {screen === "complete" && goal && state.completion ? (
          <CompleteScreen
            completion={state.completion}
            goal={goal}
            finishedGoals={finished}
            onKeepGoing={() => dispatch({ type: "keep-going" })}
            onDoneForToday={() => dispatch({ type: "done-for-today" })}
            onFinishGoal={() => dispatch({ type: "finish-goal" })}
            onKeepUsing={() => dispatch({ type: "keep-using" })}
            onFinishHere={() => dispatch({ type: "finish-here" })}
            onStartSomethingElse={() => dispatch({ type: "start-something-else" })}
          />
        ) : null}

        {screen === "resume" && goal ? (
          <ResumeScreen
            goal={goal}
            rank={rank}
            workdayCount={state.workdays.length}
            onResume={() => dispatch({ type: "resume", goalId: goal.id })}
            onPickDifferent={() => dispatch({ type: "pick-different" })}
            onReset={() => dispatch({ type: "reset" })}
          />
        ) : null}

        {screen === "close" ? (
          <CloseScreen
            workdayCount={state.workdays.length}
            example={state.goals.find((item) => item.status === "finished")?.finishLine ?? null}
            onBack={() => dispatch({ type: "keep-using" })}
          />
        ) : null}
      </main>
    </div>
  );
}
