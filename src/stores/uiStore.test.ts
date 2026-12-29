import { afterEach, describe, expect, it, vi } from "vitest";
import { createUiStore, SOP_GUIDE_SKIPPED_KEY } from "./uiStore";

describe("ui store SOP guide persistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists permanent skip and supports restoring", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    });

    const first = createUiStore();
    expect(first.getState().sopGuideSkipped).toBe(false);

    first.getState().skipSopGuide();
    expect(first.getState().sopGuideSkipped).toBe(true);
    expect(data.get(SOP_GUIDE_SKIPPED_KEY)).toBe("1");

    const reloaded = createUiStore();
    expect(reloaded.getState().sopGuideSkipped).toBe(true);

    reloaded.getState().restoreSopGuide();
    expect(reloaded.getState().sopGuideSkipped).toBe(false);
    expect(data.has(SOP_GUIDE_SKIPPED_KEY)).toBe(false);
  });
});
