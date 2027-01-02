import { useEngagement } from "../engagementStore";
import { InteractionHistory } from "./InteractionHistory";
import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { usePlatformStore } from "@/stores";
import { Button } from "@/components/Button";

export function Engagement() {
  const { accounts, initialize, error } = usePlatformStore();
  useEffect(() => {
    void initialize(true);
  }, [initialize]);
  const options = accounts.filter(
    (a) => a.platformId === "xiaohongshu" && a.enabled !== false && a.uid,
  );
  const { job, start, stop, busy, result, next, done } = useEngagement();
  const [accountId, select] = useState(job?.accountId ?? "");
  const [keyword, setKeyword] = useState(job?.keyword ?? "");
  const [comment, setComment] = useState(job?.comment ?? "");
  const [aiMode, setAi] = useState(job?.aiMode ?? false);
  const [minutes, interval] = useState(job?.minutes ?? 30);
  const [rounds, count] = useState(job?.rounds ?? 3);
  const field = "mt-2 block w-full rounded-lg border border-line bg-transparent px-3 py-2";
  const disabled =
    busy ||
    !!job ||
    !isTauri() ||
    !options.some((a) => a.id === accountId) ||
    !keyword.trim() ||
    (!aiMode && !comment.trim());
  const run = (loop: boolean) =>
    start({
      accountId,
      keyword,
      comment: aiMode ? "" : comment,
      aiMode,
      minutes: loop ? minutes : 1,
      rounds: loop ? rounds : 1,
    });
  return (
    <>
      <section className="rounded-xl border border-line p-6 text-sm">
        <h2 className="text-base font-semibold">账号养号 · 小红书首页推荐</h2>
        <p className="mt-2 opacity-75">
          每轮从首页推荐中选择一篇标题匹配的新笔记，自动点赞并公开评论。已处理的笔记会跳过。
        </p>
        <fieldset disabled={busy || !!job} className="my-5 grid gap-4 md:grid-cols-2">
          <label>
            已绑定账号
            <select className={field} value={accountId} onChange={(e) => select(e.target.value)}>
              <option value="">
                {options.length ? "请选择账号" : "请先在平台管理绑定小红书账号"}
              </option>
              {options.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.alias} · {a.uid}
                </option>
              ))}
            </select>
          </label>
          <label>
            标题关键词
            <input
              className={field}
              maxLength={50}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
          <label className="md:col-span-2">
            <input type="checkbox" checked={aiMode} onChange={(e) => setAi(e.target.checked)} />{" "}
            根据笔记内容生成并自动发送 AI 评论
          </label>
          {aiMode ? (
            <p className="md:col-span-2 opacity-75">
              笔记标题和最多 4000 字正文会发送给默认 AI
              服务，生成的评论将直接公开。未读到正文或生成失败时停止。
            </p>
          ) : (
            <>
              {" "}
              <label className="md:col-span-2">
                公开评论
                <textarea
                  className={field}
                  rows={3}
                  maxLength={200}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </label>
            </>
          )}
          <label>
            间隔（分钟）
            <input
              className={field}
              type="number"
              min={1}
              max={1440}
              value={minutes || ""}
              onChange={(e) => interval(Number(e.target.value))}
            />
          </label>
          <label>
            总轮数
            <input
              className={field}
              type="number"
              min={2}
              max={100}
              value={rounds || ""}
              onChange={(e) => count(Number(e.target.value))}
            />
          </label>
        </fieldset>
        <p className="mb-4 opacity-75">
          启动后立即执行，结束一轮后开始计时。无匹配也计一轮。切换页面继续运行，退出应用后停止。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {job ? (
            <Button onClick={stop}>{busy ? "本轮后停止" : "停止循环"}</Button>
          ) : (
            <>
              <Button disabled={disabled} onClick={() => run(false)}>
                仅执行一次
              </Button>
              <Button
                variant="primary"
                disabled={
                  disabled ||
                  !Number.isInteger(minutes) ||
                  minutes < 1 ||
                  minutes > 1440 ||
                  !Number.isInteger(rounds) ||
                  rounds < 2 ||
                  rounds > 100
                }
                onClick={() => run(true)}
              >
                启动循环
              </Button>
            </>
          )}
          {job && (
            <span>
              {done} / {job.rounds} 轮
            </span>
          )}
          {busy ? "正在执行…" : next ? "下次执行 " + new Date(next).toLocaleString() : ""}
        </div>
        <p role="status" className="mt-3">
          {isTauri() ? result || error : "请在桌面版使用账号互动"}
        </p>
      </section>
      <InteractionHistory key={accountId} accountId={accountId} />
    </>
  );
}
