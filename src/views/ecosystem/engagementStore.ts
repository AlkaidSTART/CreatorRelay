import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

export type Job = {
  accountId: string;
  keyword: string;
  aiMode: boolean;
  comment: string;
  minutes: number;
  rounds: number;
};
export type Entry = {
  id: number;
  time: string;
  title: string;
  uid: string;
  path: string;
  author: string;
  excerpt: string;
  ai: boolean;
  comment: string;
  status: string;
  uncertain?: boolean;
  sent?: boolean;
  liked?: boolean;
};
type State = {
  job?: Job;
  busy: boolean;
  next?: number;
  done: number;
  result: string;
  revision: number;
  start: (job: Job) => void;
  stop: () => void;
};
let timer: ReturnType<typeof setTimeout>;
export const useEngagement = create<State>((set, get) => {
  async function tick(job: Job) {
    if (get().job !== job) return;
    set({ busy: true, next: undefined });
    try {
      const { accountId, keyword, comment, aiMode } = job;
      const response = await invoke<Entry>("xhs_engage", { accountId, keyword, comment, aiMode });
      const done = get().done + 1;
      const repeat = get().job === job && !response.uncertain && done < job.rounds;
      const delay = job.minutes * 60000;
      set({
        done,
        job: repeat ? job : undefined,
        next: repeat ? Date.now() + delay : undefined,
        result: [response.title, response.status, response.uncertain ? "已停止，请核对" : ""]
          .filter(Boolean)
          .join(" · "),
      });
      if (repeat) timer = setTimeout(() => void tick(job), delay);
    } catch (e) {
      set({ job: undefined, result: "任务停止 · " + String(e) });
    } finally {
      set({ busy: false, revision: get().revision + 1 });
    }
  }
  return {
    busy: false,
    done: 0,
    result: "",
    revision: 0,
    start(job) {
      if (
        get().job ||
        get().busy ||
        !Number.isInteger(job.minutes) ||
        job.minutes < 1 ||
        job.minutes > 1440 ||
        !Number.isInteger(job.rounds) ||
        job.rounds < 1 ||
        job.rounds > 100
      )
        return;
      set({ job, done: 0, result: "" });
      void tick(job);
    },
    stop() {
      clearTimeout(timer);
      set({
        job: undefined,
        next: undefined,
        result: get().busy ? "本轮完成后停止" : "已停止循环",
      });
    },
  };
});
