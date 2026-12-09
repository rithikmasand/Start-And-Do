"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { activityDate, blankActivityDay, calendarYear, intensity, type ActivityCalendar, type ActivityDay } from "@/lib/activity";
import { formatDuration } from "@/lib/history";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Selection = { date: string; anchor: HTMLButtonElement; pinned: boolean };

type HeatmapProps = {
  calendar: ActivityCalendar;
  today: string;
  streak: number;
  onReflect?: (date: string, note: string) => Promise<string>;
};

export function ConsistencyHeatmap({ calendar, today, streak, onReflect }: HeatmapProps) {
  const { days, months, weeks } = useMemo(() => calendarYear(calendar.year), [calendar.year]);
  const daysByDate = useMemo(() => new Map(calendar.days.map((day) => [day.date, day])), [calendar.days]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [focusDate, setFocusDate] = useState(today);
  const scrolling = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const todayActivity = daysByDate.get(today);
  const selectedDay = selection ? daysByDate.get(selection.date) ?? blankActivityDay(selection.date) : null;

  useLayoutEffect(() => {
    const viewport = scrolling.current;
    const current = cells.current.get(today);
    if (viewport && current && viewport.scrollWidth > viewport.clientWidth) {
      viewport.scrollLeft = current.offsetLeft - viewport.clientWidth * .8;
    }
  }, [today]);

  return (
    <section className="consistency home-glass" aria-labelledby="consistency-title">
      <div className="consistency__heading">
        <h2 id="consistency-title">Consistency</h2>
        <span>{calendar.year}</span>
      </div>
      <div className="heatmap" style={{ "--heatmap-weeks": weeks } as CSSProperties}>
        <div className="heatmap__scroll" ref={scrolling}>
          <div className="heatmap__calendar">
            <div className="heatmap__weekdays" aria-hidden="true">
              {WEEKDAYS.map((label) => <span key={label}>{label}</span>)}
            </div>
            <div className="heatmap__months" aria-hidden="true">
              {months.map(({ label, col }) => <span key={label} style={{ gridColumn: col }}>{label}</span>)}
            </div>
            <div className="heatmap__days" role="group" aria-label={`Daily activity for ${calendar.year}`}>
              {days.map(({ date, col, row }, index) => {
                const day = daysByDate.get(date) ?? blankActivityDay(date);
                const isFocused = selection?.date === date;
                const future = date > today;
                return (
                  <button key={date} type="button" className="heatmap__day"
                    ref={(element) => { if (element) cells.current.set(date, element); else cells.current.delete(date); }}
                    style={{ gridArea: `${row} / ${col}` }}
                    tabIndex={date === focusDate ? 0 : -1}
                    aria-label={`${activityDate(date)}. ${dayStatus(day, future)}`}
                    aria-current={date === today ? "date" : undefined}
                    aria-describedby={isFocused && !selection?.pinned ? "activity-info" : undefined}
                    aria-expanded={isFocused && selection?.pinned ? true : undefined}
                    data-intensity={intensity(day)}
                    data-grace={day.grace && !day.credited ? true : undefined}
                    data-future={future || undefined}
                    data-note={!!day.note || undefined}
                    onPointerEnter={(event) => {
                      if (event.pointerType === "mouse" && !selection?.pinned) {
                        setSelection({ date, anchor: event.currentTarget, pinned: false });
                      }
                    }}
                    onPointerLeave={(event) => {
                      if (document.activeElement !== event.currentTarget) {
                        setSelection((current) => current?.date === date && !current.pinned ? null : current);
                      }
                    }}
                    onFocus={(event) => {
                      setFocusDate(date);
                      if (!selection?.pinned) setSelection({ date, anchor: event.currentTarget, pinned: false });
                    }}
                    onBlur={() => setSelection((current) => current?.date === date && !current.pinned ? null : current)}
                    onClick={(event) => {
                      const anchor = event.currentTarget;
                      setSelection((current) => current?.date === date && current.pinned ? null : { date, anchor, pinned: true });
                    }}
                    onKeyDown={(event) => {
                      const offset = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
                      if (offset === undefined) return;
                      event.preventDefault();
                      const target = days[Math.max(0, Math.min(days.length - 1, index + offset))];
                      setSelection(null);
                      cells.current.get(target.date)?.focus();
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <dl className="consistency__metrics">
        <div><dt>Current streak</dt><dd>{streak} {streak === 1 ? "day" : "days"}</dd></div>
        <div><dt>Today’s focus time</dt><dd>{todayActivity ? focusLabel(todayActivity) : "0s"}</dd></div>
      </dl>
      {selection && selectedDay && (
        <ActivityPopover key={`${selection.date}-${selection.pinned}`} selection={selection} day={selectedDay}
          future={selection.date > today} onReflect={onReflect} onClose={() => setSelection(null)}
        />
      )}
    </section>
  );
}

function ActivityPopover({
  selection, day, future, onReflect, onClose,
}: {
  selection: Selection;
  day: ActivityDay;
  future: boolean;
  onReflect?: HeatmapProps["onReflect"];
  onClose: () => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(day.note);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    function place() {
      const element = popup.current;
      if (!element) return;
      const bounds = selection.anchor.getBoundingClientRect();
      const margin = 12;
      const left = Math.min(window.innerWidth - element.offsetWidth - margin,
        Math.max(margin, bounds.left + bounds.width / 2 - element.offsetWidth / 2));
      const below = bounds.bottom + 10;
      const top = below + element.offsetHeight < window.innerHeight - margin
        ? below : Math.max(margin, bounds.top - element.offsetHeight - 10);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [selection, editing, day.note, error]);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !selection.anchor.contains(event.target)) {
        onClose();
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (popup.current?.contains(document.activeElement)) selection.anchor.focus();
        onClose();
      }
    }
    if (selection.pinned) document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [selection, onClose]);

  return createPortal(
    <div id="activity-info" className="activity-popover" data-pinned={selection.pinned}
      ref={popup} role={selection.pinned ? "dialog" : "tooltip"} aria-label={selection.pinned ? "Daily activity" : undefined}>
      <p className="activity-popover__date">{activityDate(day.date)}</p>
      <strong>{future ? "Upcoming day" : focusLabel(day)}</strong>
      {!future && <p className="hint">{dayStatus(day, false)}</p>}
      {day.note ? <p className="activity-popover__note">{day.note}</p> :
        !future && <p className="hint">No reflection saved.</p>}
      {selection.pinned && !future && onReflect && (editing ? (
        <form className="activity-popover__form" onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError("");
          try {
            const saved = await onReflect(day.date, draft);
            setDraft(saved);
            setEditing(false);
          } catch {
            setError("Couldn’t save your reflection.");
          } finally {
            setSaving(false);
          }
        }}>
          <label htmlFor="reflection-note">Daily reflection</label>
          <textarea id="reflection-note" className="ask-input" rows={2} maxLength={200}
            value={draft} onChange={(event) => setDraft(event.target.value)} />
          {error && <p className="hint" role="alert">{error}</p>}
          <button type="submit" className="secondary-btn" disabled={saving}>{saving ? "Saving…" : "Save reflection"}</button>
        </form>
      ) : (
        <button type="button" className="text-btn" onClick={() => { setDraft(day.note); setEditing(true); }}>
          {day.note ? "Edit reflection" : "Add reflection"}
        </button>
      ))}
      {selection.pinned && <button type="button" className="text-btn activity-popover__close" onClick={() => {
        selection.anchor.focus();
        onClose();
      }}>Close</button>}
    </div>,
    document.body,
  );
}

function focusLabel(day: ActivityDay) {
  if (day.focusSeconds !== null) return formatDuration(day.focusSeconds);
  return day.credited || day.actions > 0 ? "Time unavailable" : "0s";
}

function dayStatus(day: ActivityDay, future: boolean) {
  if (future) return "Upcoming day";
  if (day.grace && !day.credited) return "Effort Logged · Grace Pass";
  if (day.actions) return `${day.actions} completed ${day.actions === 1 ? "action" : "actions"}`;
  return day.credited ? "Workday credited" : "No work logged";
}
