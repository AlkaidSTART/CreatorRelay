import { expect, it, vi } from "vitest";
import { createAiStore } from "./aiStore";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false }));
vi.mock("./uiStore", () => ({
  useUiStore: { getState: () => ({ showToast: vi.fn(), setError: vi.fn() }) },
}));

it("keeps same-name preview configurations across tests and switches only the selected ID", async () => {
  const store = createAiStore();
  const actions = store.getState();
  await actions.initialize();
  const first = store.getState().providers[0];
  const second = await actions.saveProvider({
    name: first.name,
    baseUrl: first.baseUrl,
    apiKey: "fixture",
    model: "second",
    isDefault: false,
  });
  expect(actions.defaultProvider()?.id).toBe(first.id);
  expect(second).toBeTruthy();
  await actions.testProvider(second!.id);
  await actions.setDefaultProvider(second!.id);
  expect(store.getState().providers.map((p) => p.isDefault)).toEqual([false, true]);
  expect(actions.defaultProvider()?.model).toBe("second");
});
