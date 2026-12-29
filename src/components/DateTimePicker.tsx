import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";
import { Button } from "./Button";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Clock3 } from "./Icons";
import { Select } from "./Select";

export type DateTimePickerSize = "sm" | "md";

export interface LocalDateTimeParts {
  year: number;
  month: number; // 0-indexed (0..11)
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
}

export interface CalendarCell {
  key: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

export interface DateTimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: DateTimePickerSize;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;
const HOURS = Array.from({ length: 24 }, (_, index) => {
  const padded = String(index).padStart(2, "0");
  return { value: padded, label: padded };
});
const MINUTES = Array.from({ length: 60 }, (_, index) => {
  const padded = String(index).padStart(2, "0");
  return { value: padded, label: padded };
});

const SIZE_CLASSES: Record<DateTimePickerSize, string> = {
  sm: "h-8.5 pr-3 pl-3 text-[13px]",
  md: "h-10 pr-3.5 pl-3.5 text-sm",
};

const POPOVER_WIDTH = 296;
const POPOVER_ESTIMATED_HEIGHT = 340;
const VIEWPORT_PADDING = 10;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDateTimeLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatDateTimeParts(parts: LocalDateTimeParts): string {
  return `${parts.year}-${pad2(parts.month + 1)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function parseDateTimeLocal(value: string): LocalDateTimeParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 0 || month > 11 || hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  const probe = new Date(year, month, day, hour, minute);
  if (probe.getFullYear() !== year || probe.getMonth() !== month || probe.getDate() !== day) {
    return null;
  }
  return { year, month, day, hour, minute };
}

export function formatDateTimeDisplay(value: string): string {
  const parts = parseDateTimeLocal(value);
  if (!parts) return "";
  return `${parts.year}-${pad2(parts.month + 1)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const firstDay = new Date(year, month, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6.
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const cellDate = new Date(year, month, 1 - startOffset + index);
    const cellYear = cellDate.getFullYear();
    const cellMonth = cellDate.getMonth();
    const cellDay = cellDate.getDate();
    cells.push({
      key: `${cellYear}-${pad2(cellMonth + 1)}-${pad2(cellDay)}`,
      year: cellYear,
      month: cellMonth,
      day: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === month,
    });
  }
  return cells;
}

export const DateTimePicker = forwardRef<HTMLButtonElement, DateTimePickerProps>(
  function DateTimePicker(
    {
      id,
      value,
      onChange,
      placeholder = "选择日期和时间",
      size = "md",
      disabled = false,
      className,
      "aria-label": ariaLabel,
    },
    forwardedRef,
  ) {
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const popoverRef = useRef<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

    const parsed = useMemo(() => parseDateTimeLocal(value), [value]);
    const [now, setNow] = useState(() => new Date());
    const [viewYear, setViewYear] = useState(() => parsed?.year ?? now.getFullYear());
    const [viewMonth, setViewMonth] = useState(() => parsed?.month ?? now.getMonth());

    const assignRef = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef],
    );

    const updatePosition = useCallback(() => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const popoverHeight = popoverRef.current?.offsetHeight || POPOVER_ESTIMATED_HEIGHT;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openAbove = spaceBelow < popoverHeight + 12 && rect.top > popoverHeight + 12;
      const top = openAbove
        ? Math.max(VIEWPORT_PADDING, rect.top - popoverHeight - 6)
        : Math.min(window.innerHeight - popoverHeight - VIEWPORT_PADDING, rect.bottom + 6);
      const left = Math.max(
        VIEWPORT_PADDING,
        Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING),
      );
      setPosition({ top, left });
    }, []);

    useEffect(() => {
      if (!open) return;
      const next = parseDateTimeLocal(value);
      const fallback = new Date();
      setNow(fallback);
      setViewYear(next?.year ?? fallback.getFullYear());
      setViewMonth(next?.month ?? fallback.getMonth());
    }, [open, value]);

    useLayoutEffect(() => {
      if (!open) return;
      updatePosition();
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);
      return () => {
        window.removeEventListener("resize", updatePosition);
        window.removeEventListener("scroll", updatePosition, true);
      };
    }, [open, updatePosition]);

    useEffect(() => {
      if (!open) return;
      function handleMouseDown(event: MouseEvent) {
        const target = event.target as Element | null;
        if (
          triggerRef.current?.contains(target as Node) ||
          popoverRef.current?.contains(target as Node) ||
          target?.closest?.("[data-cr-select-portal]")
        ) {
          return;
        }
        setOpen(false);
      }
      function handleKeyDown(event: KeyboardEvent) {
        if (event.key !== "Escape") return;
        // Let open nested Select portals handle Escape first.
        if (document.querySelector("[data-cr-select-portal]")) return;
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
      window.addEventListener("mousedown", handleMouseDown);
      window.addEventListener("keydown", handleKeyDown, true);
      return () => {
        window.removeEventListener("mousedown", handleMouseDown);
        window.removeEventListener("keydown", handleKeyDown, true);
      };
    }, [open]);

    const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);
    const displayText = formatDateTimeDisplay(value);
    const activeHour = parsed ? pad2(parsed.hour) : pad2(now.getHours());
    const activeMinute = parsed ? pad2(parsed.minute) : pad2(now.getMinutes());

    function shiftMonth(delta: number) {
      const shifted = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(shifted.getFullYear());
      setViewMonth(shifted.getMonth());
    }

    function selectDay(cell: CalendarCell) {
      const base = parseDateTimeLocal(value);
      const fallback = new Date();
      onChange(
        formatDateTimeParts({
          year: cell.year,
          month: cell.month,
          day: cell.day,
          hour: base?.hour ?? fallback.getHours(),
          minute: base?.minute ?? fallback.getMinutes(),
        }),
      );
      if (!cell.inCurrentMonth) {
        setViewYear(cell.year);
        setViewMonth(cell.month);
      }
    }

    function updateTime(nextHour: number, nextMinute: number) {
      const base = parseDateTimeLocal(value);
      const fallback = new Date();
      onChange(
        formatDateTimeParts({
          year: base?.year ?? fallback.getFullYear(),
          month: base?.month ?? fallback.getMonth(),
          day: base?.day ?? fallback.getDate(),
          hour: nextHour,
          minute: nextMinute,
        }),
      );
    }

    function selectNow() {
      const current = new Date();
      onChange(formatDateTimeLocal(current));
      setViewYear(current.getFullYear());
      setViewMonth(current.getMonth());
    }

    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDay = now.getDate();

    return (
      <>
        <button
          ref={assignRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-state={open ? "open" : "closed"}
          onClick={() => setOpen((current) => !current)}
          className={cn(
            "group inline-flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-full border border-line bg-surface font-medium text-ink shadow-elevation-1 transition-[background-color,border-color,box-shadow] duration-150 hover:border-line-strong hover:bg-surface-soft focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/18 focus:outline-none data-[state=open]:border-line-strong data-[state=open]:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-50",
            SIZE_CLASSES[size],
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Calendar size={14} className="shrink-0 text-ink-muted" />
            <span
              className={cn(
                "truncate tabular-nums",
                displayText ? "text-ink" : "font-normal text-ink-muted",
              )}
            >
              {displayText || placeholder}
            </span>
          </span>
          <ChevronDown
            size={14}
            className="shrink-0 text-ink-muted transition-transform duration-150 group-data-[state=open]:rotate-180"
          />
        </button>

        {open &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={popoverRef}
              data-cr-datetime-portal=""
              data-state="open"
              role="dialog"
              aria-label="选择日期和时间"
              style={{ top: position.top, left: position.left, width: POPOVER_WIDTH }}
              className="cr-popover fixed z-[55] rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-overlay"
            >
              {/* Month Header */}
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="上个月"
                  onClick={() => shiftMonth(-1)}
                  className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="text-[13px] font-semibold tabular-nums text-ink">
                  {viewYear} 年 {viewMonth + 1} 月
                </span>
                <button
                  type="button"
                  aria-label="下个月"
                  onClick={() => shiftMonth(1)}
                  className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="mb-0.5 grid grid-cols-7 text-center">
                {WEEKDAYS.map((label) => (
                  <span key={label} className="py-0.5 text-[11px] font-medium text-ink-muted">
                    {label}
                  </span>
                ))}
              </div>

              {/* Day Grid */}
              <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {cells.map((cell) => {
                  const isSelected =
                    parsed !== null &&
                    parsed.year === cell.year &&
                    parsed.month === cell.month &&
                    parsed.day === cell.day;
                  const isToday =
                    cell.year === todayYear && cell.month === todayMonth && cell.day === todayDay;
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => selectDay(cell)}
                      aria-pressed={isSelected}
                      aria-label={`${cell.year}-${pad2(cell.month + 1)}-${pad2(cell.day)}`}
                      className={cn(
                        "mx-auto grid h-7.5 w-7.5 cursor-pointer place-items-center rounded-full text-[12.5px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25",
                        isSelected
                          ? "bg-btn-primary font-semibold text-btn-primary-on"
                          : cell.inCurrentMonth
                            ? "text-ink hover:bg-hover"
                            : "text-ink-faint hover:bg-hover hover:text-ink-secondary",
                        !isSelected && isToday && "ring-1 ring-line-strong",
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {/* Time Selector */}
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <Clock3 size={14} className="text-ink-muted" />
                  时间
                </span>
                <div className="flex items-center gap-1.5">
                  <Select
                    size="sm"
                    aria-label="选择小时"
                    value={activeHour}
                    options={HOURS}
                    onValueChange={(next) => updateTime(Number(next), Number(activeMinute))}
                    className="min-w-18"
                    contentClassName="max-h-52"
                  />
                  <span className="text-xs font-semibold text-ink-muted">:</span>
                  <Select
                    size="sm"
                    aria-label="选择分钟"
                    value={activeMinute}
                    options={MINUTES}
                    onValueChange={(next) => updateTime(Number(activeHour), Number(next))}
                    className="min-w-18"
                    contentClassName="max-h-52"
                  />
                </div>
              </div>

              {/* Footer Actions */}
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2">
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={selectNow}>
                    此刻
                  </Button>
                  {value && (
                    <Button variant="ghost" size="sm" onClick={() => onChange("")}>
                      清除
                    </Button>
                  )}
                </div>
                <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
                  确定
                </Button>
              </div>
            </div>,
            document.body,
          )}
      </>
    );
  },
);
