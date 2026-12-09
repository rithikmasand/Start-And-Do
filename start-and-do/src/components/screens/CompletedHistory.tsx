import { completionDate, completionTime, formatDuration, type CompletedAction } from "@/lib/history";

export function CompletedHistory({ entries }: { entries: CompletedAction[] }) {
  const groups = new Map<string, CompletedAction[]>();
  for (const entry of entries) {
    const date = entry.completedAt ? completionDate(entry.completedAt) : "Earlier entries";
    const group = groups.get(date);
    if (group) group.push(entry);
    else groups.set(date, [entry]);
  }

  return (
    <section className="completed-history" aria-labelledby="completed-heading">
      <header className="history-header">
        <h1 id="completed-heading" className="accomplishment">Completed actions</h1>
        <p className="hint">Look back at what you finished and find a pace that works for you.</p>
      </header>
      {groups.size === 0 && <p className="panel">Your completed actions will show up here.</p>}
      {[...groups].map(([date, actions]) => (
        <section className="history-group" key={date}>
          <h2 className="history-date">{date}</h2>
          <ol className="history-list">
            {actions.map((entry) => (
              <li className="saved-card history-entry" key={`${entry.goalId}-${entry.completionNumber}`}>
                <div className="history-entry__body">
                  <h3 className="saved-title">{entry.action}</h3>
                  <p className="hint">Goal · {entry.goal}</p>
                  <div className="history-entry__time">
                    {entry.completedAt ? (
                      <time dateTime={entry.completedAt}>{completionDate(entry.completedAt)} · {completionTime(entry.completedAt)}</time>
                    ) : <span>Submission time unavailable</span>}
                    <span>{entry.durationSeconds === null ? "Duration unavailable" : formatDuration(entry.durationSeconds)}</span>
                  </div>
                </div>
                {entry.verdict && <span className="history-badge" data-verified={entry.verdict === "matches"}>
                  {entry.verdict === "matches" ? "Verified" : "Proof inconclusive"}
                </span>}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </section>
  );
}
