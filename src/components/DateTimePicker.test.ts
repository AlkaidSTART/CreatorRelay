import { describe, expect, it } from "vitest";
import {
  buildCalendarCells,
  formatDateTimeDisplay,
  formatDateTimeLocal,
  formatDateTimeParts,
  parseDateTimeLocal,
} from "./DateTimePicker";

describe("DateTimePicker helpers", () => {
  it("formats and parses local datetime strings accurately", () => {
    const date = new Date(2026, 11, 29, 8, 5);
    const local = formatDateTimeLocal(date);
    expect(local).toBe("2026-12-29T08:05");
    expect(parseDateTimeLocal(local)).toEqual({
      year: 2026,
      month: 11,
      day: 29,
      hour: 8,
      minute: 5,
    });
    expect(formatDateTimeParts({ year: 2026, month: 0, day: 3, hour: 19, minute: 30 })).toBe(
      "2026-01-03T19:30",
    );
    expect(formatDateTimeDisplay("2026-12-29T08:05")).toBe("2026-12-29 08:05");
  });

  it("rejects malformed or impossible local datetime strings", () => {
    expect(parseDateTimeLocal("")).toBeNull();
    expect(parseDateTimeLocal("2026-13-01T10:00")).toBeNull();
    expect(parseDateTimeLocal("2026-02-30T10:00")).toBeNull();
    expect(parseDateTimeLocal("2026-12-29T24:00")).toBeNull();
    expect(formatDateTimeDisplay("invalid")).toBe("");
  });

  it("builds a 6x7 Monday-first calendar grid", () => {
    // 2026-12-01 is Tuesday (startOffset = 1, so cell[0] is Monday 2026-11-30).
    const cells = buildCalendarCells(2026, 11);
    expect(cells).toHaveLength(42);
    expect(cells[0]).toMatchObject({
      key: "2026-11-30",
      year: 2026,
      month: 10,
      day: 30,
      inCurrentMonth: false,
    });
    expect(cells[1]).toMatchObject({
      key: "2026-12-01",
      year: 2026,
      month: 11,
      day: 1,
      inCurrentMonth: true,
    });
    expect(cells.filter((cell) => cell.inCurrentMonth)).toHaveLength(31);
  });
});
