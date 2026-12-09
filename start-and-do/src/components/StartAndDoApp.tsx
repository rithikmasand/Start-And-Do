"use client";

import { useEffect, useRef, useState } from "react";
import { RankHud } from "@/components/RankHud";
import { HomeScreen } from "@/components/screens/HomeScreen";
import { BackgroundSettings } from "@/components/BackgroundSettings";
import { useProgress } from "@/components/useProgress";
import { CloseScreen } from "@/components/screens/CloseScreen";
import { CompletedHistory } from "@/components/screens/CompletedHistory";
import { CompleteScreen } from "@/components/screens/CompleteScreen";
import { DoScreen } from "@/components/screens/DoScreen";
import { ResumeScreen } from "@/components/screens/ResumeScreen";
import { StartScreen } from "@/components/screens/StartScreen";
import { activeGoal, finishedCount } from "@/lib/flow";
import { rankFor } from "@/lib/ranks";

const TABS = [
  { id: "home", label: "Home" },
  { id: "todo", label: "To-Do" },
  { id: "completed", label: "Completed" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function StartAndDoApp({ practice = false }: { practice?: boolean }) {
  const {
    state, rank: savedRank, daily, graceDenied, proofResults, history, activity, today, dispatch, pending, loading, saving, problem,
    flushEdits, suggest, reflect,
  } = useProgress(practice);

  const [tab, setTab] = useState<TabId>("home");
  const tabButtons = useRef<Partial<Record<TabId, HTMLButtonElement>>>({});
  const goal = activeGoal(state);
  const completionEntry = goal && state.completion
    ? history.find((entry) => entry.goalId === goal.id && entry.completionNumber === goal.completed.length)
    : undefined;

  useEffect(() => {
    if (state.completion && state.screen === "complete") setTab("todo");
  }, [state.completion, state.screen]);
  const finished = finishedCount(state);
  const rank = savedRank ?? rankFor(state.workdays.length, finished);

  function openGoal(goalId: string) {
    setTab("todo");
    dispatch({ type: "resume", goalId });
  }

  let screen = state.screen;
  if ((screen === "do" || screen === "resume" || screen === "complete") && !goal) {
    screen = "start";
  }

  return (
    <div className="app-bg" data-screen={tab === "completed" ? "history" : screen}>
      <BackgroundSettings rank={rank.id} />
      <main className="app-shell workspace-shell">
        <nav className="app-nav" aria-label="Start and Do navigation">
          <div className="app-tabs" role="tablist" aria-label="Workspace"
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const index = TABS.findIndex((item) => item.id === tab);
              const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1
                : (index + (event.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
              const next = TABS[nextIndex].id;
              setTab(next);
              tabButtons.current[next]?.focus();
            }}>
            {TABS.map(({ id, label }) => (
              <button key={id} type="button" role="tab" id={`${id}-tab`} aria-controls={`${id}-panel`}
                aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
                ref={(node) => { if (node) tabButtons.current[id] = node; }}
                onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <RankHud rank={rank} status={daily?.status ?? (today && state.workdays.includes(today) ? "credited" : "open")} />
        </nav>
        {daily?.reset && tab !== "completed" && <div className="daily-notice workspace-notice" role="status">
          <strong>Streak reset</strong>
          <p>You missed a full local day. Your rank is No Rank with 0 workdays. Your goals are still saved.</p>
        </div>}
        {problem && <div className="save-problem workspace-notice" role="alert">
          <p>{problem.message}</p>
          <button type="button" className="secondary-btn"
            onClick={() => problem.reload ? window.location.reload() : problem.retry()}>
            {problem.reload ? "Reload progress" : "Try again"}
          </button>
        </div>}
        <div id="home-panel" role="tabpanel" aria-labelledby="home-tab" hidden={tab !== "home"}>
          {tab === "home" && <HomeScreen
            goal={goal?.status !== "finished" ? goal : null}
            draft={state.draft} ready={!loading && (practice || !!savedRank)} busy={pending || !!problem}
            calendar={activity} today={today} streak={daily?.streakDays ?? state.workdays.length}
            onDraft={(value) => dispatch({ type: "draft", value })}
            onStart={() => { setTab("todo"); dispatch({ type: "begin" }); }}
            onResume={() => { if (goal) openGoal(goal.id); }}
            onReflect={practice ? undefined : reflect}
          />}
        </div>
        <div id="completed-panel" role="tabpanel" aria-labelledby="completed-tab" tabIndex={0} hidden={tab !== "completed"}>
          {loading ? <p className="hint" role="status">Loading completed actions…</p> : <CompletedHistory entries={history} />}
        </div>
        <div id="todo-panel" role="tabpanel" aria-labelledby="todo-tab" hidden={tab !== "todo"}>
          {daily?.status === "effort" && <div className="daily-notice" role="status">
            <strong>Effort Logged</strong>
            <p>Today is protected by your Grace Pass. Your workday count stays the same.</p>
          </div>}
          {graceDenied && <div className="daily-notice" role="status">
            <strong>Grace Pass already used</strong>
            <p>You used one yesterday. A completed action today will keep your streak.</p>
          </div>}
          {loading && <p className="hint" role="status">Loading saved progress…</p>}
          <fieldset className="flow-controls" disabled={loading || pending || !!problem}>
            {(!loading && (practice || savedRank)) && <>
              {screen === "start" ? (
                <StartScreen
                  preview={practice ? state.preview : undefined}
                  rank={rank}
                  goals={state.goals}
                  proofResults={proofResults}
                  onCreate={() => setTab("home")}
                  onPreview={(preview) => dispatch({ type: "set-preview", preview })}
                  onResume={openGoal}
                  onReset={practice ? () => dispatch({ type: "reset" }) : undefined}
                />
              ) : null}

              {screen === "do" && goal ? (
                <DoScreen
                  goal={goal}
                  onEdit={(patch) => dispatch({ type: "edit-goal", patch })}
                  onCommitEdit={flushEdits}
                  onSuggest={suggest}
                  onFinishGoal={() => dispatch({ type: "finish-goal" })}
                  onPickDifferent={() => dispatch({ type: "pick-different" })}
                  onDone={() => dispatch({ type: "done" })}
                  proofRequired={daily?.proofRequired.includes(goal.id) ?? false}
                  canUseGrace={daily?.canUseGrace ?? true}
                  onVerified={practice ? undefined : (proofReview, finished) => dispatch({
                    type: finished ? "finish-goal" : "done", proofReview,
                  })}
                  onTimingResume={() => dispatch({ type: "resume-timing" })}
                  onEffort={practice ? undefined : (graceReview) => dispatch({ type: "done-for-today", graceReview })}
                  onReset={practice ? () => dispatch({ type: "reset" }) : undefined}
                />
              ) : null}

              {screen === "complete" && goal && state.completion ? (
                <CompleteScreen
                  completion={state.completion}
                  entry={completionEntry}
                  proof={proofResults[goal.id]}
                  rank={savedRank ?? undefined}
                  goal={goal}
                  finishedGoals={finished}
                  finishedExample={state.goals.find((item) => item.status === "finished")?.puttingOff ?? null}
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
                  proof={proofResults[goal.id]}
                  onResume={() => dispatch({ type: "resume", goalId: goal.id })}
                  onPickDifferent={() => dispatch({ type: "pick-different" })}
                  onReset={practice ? () => dispatch({ type: "reset" }) : undefined}
                />
              ) : null}

              {screen === "close" ? (
                <CloseScreen
                  workdayCount={state.workdays.length}
                  example={state.goals.find((item) => item.status === "finished")?.puttingOff ?? null}
                  practice={practice}
                  onBack={() => dispatch({ type: "keep-using" })}
                />
              ) : null}
            </>}
          </fieldset>
          {saving && !problem && <p className="hint save-status" role="status">Saving progress…</p>}
        </div>
      </main>
    </div>
  );
}
