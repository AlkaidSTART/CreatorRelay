import { invoke, isTauri } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import { Button } from "@/components/Button";
import { type Entry, useEngagement } from "../engagementStore";
export function InteractionHistory({ accountId }: { accountId: string }) {
  const revision = useEngagement((s) => s.revision);
  const [rows, setRows] = useState<Entry[]>([]);
  const [pages, setPages] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    setError("");
    void invoke<Entry[]>("xhs_history", { accountId, before: pages[pages.length - 1] ?? null })
      .then((items) => {
        if (active) setRows(items);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [accountId, pages, revision, refresh]);
  return (
    <section className="mt-5 rounded-xl border border-line p-6 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-base">
          互动历史 · {accountId ? "所选账号" : "全部账号"}
        </h2>
        <Button
          onClick={() => {
            setPages([]);
            reload(refresh + 1);
          }}
        >
          刷新
        </Button>
      </div>
      {error || (!rows.length && <p className="py-5 opacity-70">暂无记录</p>)}
      {rows.map((row) => (
        <article key={row.id} className="mt-4 border-t border-line pt-4 break-words">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{row.title}</strong>
            <span className="opacity-70">
              {new Date(row.time).toLocaleString()} · 小红书号 {row.uid}
            </span>
          </div>
          <div className="my-2 opacity-75">
            {row.author || "作者未知"} ·{" "}
            <button
              className="underline"
              onClick={() =>
                void navigator.clipboard.writeText("https://www.xiaohongshu.com" + row.path).then(
                  () => setError("原文链接已复制"),
                  () => setError("复制失败"),
                )
              }
            >
              复制原文链接
            </button>
          </div>
          {row.excerpt && <p className="mb-2 whitespace-pre-wrap opacity-80">{row.excerpt}</p>}
          {row.comment && (
            <p className="my-2 rounded-lg bg-black/5 p-3">
              {row.ai ? "AI" : "手写"}
              {row.sent ? "评论" : "拟发评论"} · {row.comment}
            </p>
          )}
          <p className={row.sent ? "text-emerald-600" : "text-amber-600"}>
            {row.liked && !row.sent ? "已点赞 · " : ""}
            {row.status}
          </p>
        </article>
      ))}
      <div className="mt-4 flex gap-2">
        {pages.length > 0 && <Button onClick={() => setPages(pages.slice(0, -1))}>上一页</Button>}
        {rows.length === 30 && (
          <Button onClick={() => setPages([...pages, rows[29].id])}>下一页</Button>
        )}
      </div>
    </section>
  );
}
