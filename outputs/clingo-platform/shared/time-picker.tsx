"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import styles from "./time-picker.module.css";

const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
const validTime = new RegExp(`^${timePattern}$`);
const quarterHours = Array.from({ length: 96 }, (_, index) => {
  const label = `${String(Math.floor(index / 4)).padStart(2, "0")}:${String(index % 4 * 15).padStart(2, "0")}`;
  return { value: label, label };
});

export function TimePicker({ value, onChange, label, disabled, required, name, options = quarterHours, quarterOnly = false, className }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  options?: { label: string; value: string }[];
  quarterOnly?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const editable = options === quarterHours;
  const pattern = quarterOnly ? "([01][0-9]|2[0-3]):(00|15|30|45)" : timePattern;
  const expanded = open && !disabled && options.length > 0;
  const selected = options.findIndex(option => option.value === value);
  const optionIndex = Math.min(active, options.length - 1);

  function show() {
    if (expanded || disabled || !options.length) return;
    const nearest = editable && validTime.test(value) ? Number(value.slice(0, 2)) * 4 + Math.floor(Number(value.slice(3)) / 15) : 0;
    setActive(selected < 0 ? nearest : selected);
    setOpen(true);
    input.current?.select();
  }

  function close() {
    setOpen(false);
    setEditing(null);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    close();
    input.current?.focus();
    const length = input.current?.value.length ?? 0;
    input.current?.setSelectionRange(length, length);
  }

  useLayoutEffect(() => {
    if (!expanded) return;
    function position() {
      if (!field.current || !list.current) return;
      const anchor = field.current.getBoundingClientRect();
      const below = window.innerHeight - anchor.bottom - 13;
      const above = anchor.top - 13;
      const upwards = below < 180 && above > below;
      Object.assign(list.current.style, {
        left: Math.max(8, Math.min(anchor.left, document.documentElement.clientWidth - anchor.width - 8)) + "px",
        width: anchor.width + "px",
        maxHeight: Math.min(423, upwards ? above : below) + "px",
        top: upwards ? "auto" : anchor.bottom + 5 + "px",
        bottom: upwards ? window.innerHeight - anchor.top + 5 + "px" : "auto"
      });
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !field.current?.contains(event.target) && !list.current?.contains(event.target)) close();
    }
    position();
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
  }, [expanded]);

  useLayoutEffect(() => {
    const option = list.current?.children[optionIndex] as HTMLElement | undefined;
    if (expanded && option && list.current) {
      list.current.scrollTop = option.offsetTop - option.offsetHeight * 2;
    }
  }, [expanded, optionIndex]);

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!expanded) show();
      else setActive(Math.max(0, Math.min(optionIndex + (event.key === "ArrowDown" ? 1 : -1), options.length - 1)));
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      if (editing === null) choose(optionIndex);
      else if (new RegExp(`^${pattern}$`).test(editing)) close();
      else event.currentTarget.reportValidity();
    }
  }

  return <div ref={field} className={[styles.field, className].filter(Boolean).join(" ")} data-open={expanded}>
    <input ref={input} role="combobox" aria-label={label} aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      aria-activedescendant={expanded ? `${id}-${optionIndex}` : undefined} aria-autocomplete="none" disabled={disabled || !options.length}
      required={editable && required} name={editable ? name : undefined} pattern={editable ? pattern : undefined}
      placeholder={options.length ? "Godzina" : "Brak godzin"} readOnly={!editable} autoComplete="off" maxLength={5}
      value={editable ? editing ?? value : options[selected]?.label ?? ""}
      onClick={show} onKeyDown={handleKey} onBlur={() => setEditing(null)}
      onChange={event => {
        const next = event.target.value;
        setEditing(next);
        if (new RegExp(`^${pattern}$`).test(next)) onChange(next);
      }} />
    <button type="button" className={styles.toggle} aria-label={expanded ? "Zamknij listę godzin" : "Pokaż listę godzin"} tabIndex={-1}
      disabled={disabled || !options.length} onPointerDown={event => event.preventDefault()} onClick={() => {
        input.current?.focus();
        if (expanded) close(); else show();
      }}><span aria-hidden="true" className={expanded ? styles.cross : styles.clock} /></button>
    {expanded && createPortal(<div ref={list} id={id} role="listbox" aria-label={label} className={styles.list}>
      {options.map((option, index) => <div key={option.value} id={`${id}-${index}`} role="option"
        aria-selected={index === selected} data-active={index === optionIndex} className={styles.option}
        onPointerDown={event => { if (event.pointerType === "mouse") event.preventDefault(); }}
        onClick={() => choose(index)}>
        {option.label}{index === selected && <span className={styles.check} aria-hidden="true" />}
      </div>)}
    </div>, field.current?.closest("dialog") ?? document.body)}
  </div>;
}
