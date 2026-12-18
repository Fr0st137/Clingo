"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { parseDay, shiftDate, warsawToday, weekDates } from "../lib/provider-schedule";
import styles from "./date-picker.module.css";

const weekdays = ["PN", "WT", "ŚR", "CZ", "PT", "SB", "ND"];
const monthLabel = new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("pl-PL", { dateStyle: "full", timeZone: "UTC" });

function isoWeek(monday: string) {
  const thursday = parseDay(shiftDate(monday, 3));
  const first = parseDay(thursday.getUTCFullYear() + "-01-01");
  return 1 + Math.floor((thursday.getTime() - first.getTime()) / 604800000);
}

export function DatePicker({ value, onChange, label, triggerClassName, min, max }: {
  value: string;
  onChange: (date: string) => void;
  label: ReactNode;
  triggerClassName?: string;
  min?: string;
  max?: string;
}) {
  const [month, setMonth] = useState<string | null>(null);
  const [cursor, setCursor] = useState(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const open = month !== null;
  const today = warsawToday();

  function close() {
    setMonth(null);
    trigger.current?.focus();
  }

  useLayoutEffect(() => {
    if (!open) return;
    function position() {
      if (!panel.current || !trigger.current) return;
      const anchor = trigger.current.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel.current;
      const left = Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, document.documentElement.clientWidth - width - 8));
      const top = anchor.bottom + 5 + height > window.innerHeight && anchor.top >= height + 5
        ? anchor.top - height - 5 : Math.max(8, Math.min(anchor.bottom + 5, window.innerHeight - height - 8));
      Object.assign(panel.current.style, { left: left + "px", top: top + "px" });
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) setMonth(null);
    }
    position();
    panel.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  const focusMovedDay = useRef(false);
  useLayoutEffect(() => {
    if (focusMovedDay.current) {
      focusMovedDay.current = false;
      panel.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)?.focus();
    }
  }, [cursor]);

  function browse(direction: number) {
    const date = parseDay(month + "-01");
    date.setUTCMonth(date.getUTCMonth() + direction);
    const first = date.toISOString().slice(0, 10);
    setCursor(min && first < min ? min : first);
    setMonth(first.slice(0, 7));
  }

  function move(event: KeyboardEvent, day: string) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(event.key in offsets)) return;
    event.preventDefault();
    const next = shiftDate(day, offsets[event.key]);
    if ((min && next < min) || (max && next > max)) return;
    focusMovedDay.current = true;
    setCursor(next);
    setMonth(next.slice(0, 7));

  }

  const first = month ? weekDates(month + "-01")[0] : "";
  const mondays = month ? Array.from({ length: 6 }, (_, index) => shiftDate(first, index * 7)) : [];
  return <>
    <button type="button" className={triggerClassName} ref={trigger} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { if (open) close(); else {
        const initial = min && value < min ? min : max && value > max ? max : value;
        setCursor(initial);
        setMonth(initial.slice(0, 7));
      } }}>{label}</button>
    {month && createPortal(<div ref={panel} id={id} role="dialog" aria-label="Wybierz datę" className={styles.panel}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }}>
      <div className={styles.weeks}>
        <span className={styles.caption}>Tydzień</span>
        {mondays.map(day => <span key={day}>{isoWeek(day)}</span>)}
      </div>
      <div className={styles.calendar}>
        <div className={styles.heading}>
          <button type="button" aria-label="Poprzedni miesiąc" disabled={!!min && month <= min.slice(0, 7)} onClick={() => browse(-1)}><i /></button>
          <span aria-live="polite">{monthLabel.format(parseDay(month + "-01"))}</span>
          <button type="button" aria-label="Następny miesiąc" disabled={!!max && month >= max.slice(0, 7)} onClick={() => browse(1)}><i /></button>
        </div>
        <div className={styles.days}>{weekdays.map(name => <span className={styles.caption} key={name}>{name}</span>)}</div>
        <div className={styles.grid}>{mondays.flatMap(monday => weekDates(monday).map((day, column) =>
          <button type="button" key={day} disabled={Boolean((min && day < min) || (max && day > max))} data-date={day} data-outside={day.slice(0, 7) !== month}
            data-muted={column === 6 || (day.slice(0, 7) === month && day < today)}
            aria-pressed={day === value} aria-label={fullDate.format(parseDay(day))} tabIndex={day === cursor ? 0 : -1}
            onKeyDown={event => move(event, day)} onClick={() => { onChange(day); close(); }}>
            <span>{Number(day.slice(8))}</span>
          </button>
        ))}</div>
      </div>
    </div>, trigger.current?.closest("dialog") ?? document.body)}
  </>;
}
