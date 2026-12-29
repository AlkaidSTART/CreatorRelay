import { createElement, Fragment } from "react";
import { describe, expect, it } from "vitest";
import {
  EMPTY_SELECT_VALUE,
  decodeSelectValue,
  encodeSelectValue,
  extractOptionText,
  hasEmptySelectOption,
  isSelectOptionGroup,
  normalizeSelectValue,
  parseSelectChildren,
} from "./Select";

describe("Select helpers", () => {
  it("encodes and decodes empty-string option values safely for Radix", () => {
    expect(encodeSelectValue("", true)).toBe(EMPTY_SELECT_VALUE);
    expect(encodeSelectValue("", false)).toBe("");
    expect(encodeSelectValue("acc_1", true)).toBe("acc_1");

    expect(decodeSelectValue(EMPTY_SELECT_VALUE)).toBe("");
    expect(decodeSelectValue("acc_1")).toBe("acc_1");
  });

  it("normalizes controlled and uncontrolled select values", () => {
    expect(normalizeSelectValue(undefined)).toBeUndefined();
    expect(normalizeSelectValue("")).toBe("");
    expect(normalizeSelectValue(42)).toBe("42");
    expect(normalizeSelectValue(["first", "second"])).toBe("first");
    expect(normalizeSelectValue([])).toBe("");
  });

  it("extracts readable text from nested JSX children", () => {
    expect(extractOptionText(["小红书", " · ", "技术", " · ", "需重新授权"])).toBe(
      "小红书 · 技术 · 需重新授权",
    );
    expect(extractOptionText(createElement("span", null, "Bilibili", false, null, " · 主号"))).toBe(
      "Bilibili · 主号",
    );
  });

  it("parses option children, fragments, disabled flags, and omitted values", () => {
    const entries = parseSelectChildren([
      createElement("option", { key: "all", value: "" }, "选择平台账号"),
      false,
      null,
      createElement(
        Fragment,
        { key: "frag" },
        createElement("option", { key: "xhs", value: "xhs-1" }, "小红书", " · ", "技术"),
        createElement("option", { key: "disabled", disabled: true }, "仅文本值"),
      ),
    ]);

    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      value: "",
      textValue: "选择平台账号",
      disabled: undefined,
    });
    expect(entries[1]).toMatchObject({
      value: "xhs-1",
      textValue: "小红书 · 技术",
    });
    expect(entries[2]).toMatchObject({
      value: "仅文本值",
      textValue: "仅文本值",
      disabled: true,
    });
    expect(hasEmptySelectOption(entries)).toBe(true);
  });

  it("parses optgroup children and propagates group disabled state", () => {
    const entries = parseSelectChildren(
      createElement(
        "optgroup",
        { label: "已禁用分组", disabled: true },
        createElement("option", { value: "a" }, "选项 A"),
        createElement("option", { value: "" }, "空值选项"),
      ),
    );

    expect(entries).toEqual([
      {
        label: "已禁用分组",
        disabled: true,
        options: [
          { value: "a", label: "选项 A", disabled: true, textValue: "选项 A" },
          { value: "", label: "空值选项", disabled: true, textValue: "空值选项" },
        ],
      },
    ]);
    expect(isSelectOptionGroup(entries[0])).toBe(true);
    expect(hasEmptySelectOption(entries)).toBe(true);
  });
});
