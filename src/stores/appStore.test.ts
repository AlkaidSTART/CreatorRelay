import { describe, expect, it } from "vitest";
import { PLATFORM_CATEGORIES } from "../data/demoData";
import {
  createContentStore,
  createPlatformStore,
  createUiStore,
  createWorkspaceStore,
} from "./appStore";

describe("stores", () => {
  it("initializes workspace store with clean defaults", () => {
    const store = createWorkspaceStore();
    const state = store.getState();

    expect(state.workspace).toBeNull();
    expect(state.documents).toEqual([]);
    expect(state.selectedId).toBe("");
    expect(state.content).toBe("");
    expect(state.saveState).toBe("saved");
    expect(state.loading).toBe(true);
    expect(state.revisions.length).toBeGreaterThan(0);
  });

  it("updates editor content and marks it unsaved atomically", () => {
    const store = createWorkspaceStore();
    const observedTransitions: Array<{ content: string; saveState: string }> = [];
    store.subscribe(({ content, saveState }) => observedTransitions.push({ content, saveState }));

    store.getState().updateContent("# Draft");

    expect(store.getState().content).toBe("# Draft");
    expect(store.getState().saveState).toBe("unsaved");
    expect(observedTransitions).toEqual([{ content: "# Draft", saveState: "unsaved" }]);
  });

  it("toggles UI panels and sidebar cleanly", () => {
    const ui = createUiStore();

    expect(ui.getState().sidebarOpen).toBe(true);
    expect(ui.getState().rightPanel).toBe("none");

    ui.getState().toggleSidebar();
    expect(ui.getState().sidebarOpen).toBe(false);

    ui.getState().toggleRightPanel("info");
    expect(ui.getState().rightPanel).toBe("info");

    ui.getState().toggleRightPanel("history");
    expect(ui.getState().rightPanel).toBe("history");

    ui.getState().toggleRightPanel("history");
    expect(ui.getState().rightPanel).toBe("none");

    expect(ui.getState().theme).toBe("light");
    ui.getState().setTheme("cobalt");
    expect(ui.getState().theme).toBe("cobalt");
    ui.getState().setBackgroundTheme("dark");
    expect(ui.getState().theme).toBe("cobalt-dark");
    ui.getState().setAccentTheme("emerald");
    expect(ui.getState().theme).toBe("emerald-dark");
    ui.getState().setAccentTheme("crimson");
    expect(ui.getState().theme).toBe("crimson-dark");
    ui.getState().setAccentTheme("neutral");
    expect(ui.getState().theme).toBe("dark");
    ui.getState().setBackgroundTheme("light");
    expect(ui.getState().theme).toBe("light");
  });

  it("manages shared content filters and assistant messages", () => {
    const content = createContentStore();
    const initialCount = content.getState().assistantMessages.length;

    content.getState().setPublishingFilter("SCHEDULED");
    expect(content.getState().publishingFilter).toBe("SCHEDULED");

    content.getState().sendAssistantPrompt("把当前主稿适配为掘金版本");
    const messages = content.getState().assistantMessages;
    expect(messages.length).toBe(initialCount + 2);
    expect(messages[messages.length - 1].toolCall?.name).toBe("studio_adapt_content");
  });

  it("supports all 10 UI platforms categorized by type", () => {
    const platform = createPlatformStore();
    const accounts = platform.getState().accounts;
    const names = accounts.map((account) => account.platformName);

    expect(names).toEqual(
      expect.arrayContaining([
        "掘金",
        "CSDN",
        "知乎",
        "微信公众号",
        "Bilibili",
        "YouTube",
        "抖音",
        "快手",
        "小红书",
        "微博",
      ]),
    );
    expect(accounts.length).toBe(10);

    const validCategoryIds = new Set(PLATFORM_CATEGORIES.map((category) => category.id));
    for (const account of accounts) {
      expect(validCategoryIds.has(account.category)).toBe(true);
    }
    for (const category of PLATFORM_CATEGORIES) {
      expect(accounts.some((account) => account.category === category.id)).toBe(true);
    }

    expect(platform.getState().categoryFilter).toBe("ALL");
    platform.getState().setCategoryFilter("video");
    expect(platform.getState().categoryFilter).toBe("video");
  });
});
