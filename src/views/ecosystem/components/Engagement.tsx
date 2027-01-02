import { invoke, isTauri } from "@tauri-apps/api/core";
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
  const [accountId, select] = useState("");
  const [keyword, setKeyword] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const field = "mt-2 block w-full rounded-lg border border-line bg-transparent px-3 py-2";
  async function run() {
    setBusy(true);
    setResult("");
    try {
      const response = await invoke<{ title: string; status: string }>("xhs_engage", {
        accountId,
        keyword,
        comment,
      });
      setResult([response.title, response.status].filter(Boolean).join(" · "));
    } catch (e) {
      setResult(String(e) + "。请在创作者中心核对后再操作。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl border border-line p-6 text-sm">
      <h2 className="text-base font-semibold">账号养号 · 小红书首页推荐</h2>
      <p className="mt-2 opacity-75">
        实验功能。每次只处理当前推荐流中第一条标题匹配的笔记，自动点赞并公开发送下方评论。已点赞则跳过。
      </p>
      <fieldset
        disabled={busy}
        className="my-5 grid gap-4 md:grid-cols-2"
        onChange={() => setResult("")}
      >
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
          公开评论
          <textarea
            className={field}
            rows={3}
            maxLength={200}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>
      </fieldset>
      <Button
        variant="primary"
        disabled={
          busy ||
          !isTauri() ||
          !options.some((a) => a.id === accountId) ||
          !keyword.trim() ||
          !comment.trim()
        }
        onClick={() => void run()}
      >
        {busy ? "正在核对账号并执行互动…" : "自动点赞并发送评论一次"}
      </Button>
      <p role="status" className="mt-3">
        {isTauri() ? result || error : "请在桌面版使用账号互动"}
      </p>
    </section>
  );
}
