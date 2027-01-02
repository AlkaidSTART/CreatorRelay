import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { useEngagement as store } from "./engagementStore";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const job = { accountId: "a", keyword: "旅行", aiMode: true, comment: "", minutes: 1, rounds: 2 };
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(invoke).mockResolvedValue({ status: "ok" });
});
afterEach(() => {
  store.getState().stop();
  vi.useRealTimers();
});
it("waits between rounds and finishes at the limit", async () => {
  store.getState().start(job);
  store.getState().start(job);
  await vi.advanceTimersByTimeAsync(59999);
  expect(invoke).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(120000);
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(store.getState().job).toBeUndefined();
});
it("does not restart after stop during a run", async () => {
  store.getState().start(job);
  store.getState().stop();
  await vi.advanceTimersByTimeAsync(120000);
  expect(invoke).toHaveBeenCalledTimes(1);
});
it("stops if confirmation is missing", async () => {
  vi.mocked(invoke).mockResolvedValueOnce({ uncertain: true });
  store.getState().start(job);
  await vi.advanceTimersByTimeAsync(120000);
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(store.getState().job).toBeUndefined();
});
