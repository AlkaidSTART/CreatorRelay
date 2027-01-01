import "./desk.css";
import { Landscape } from "./Landscape";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { isTauri } from "@tauri-apps/api/core";
import {
  ArrowUpRight,
  Check,
  LoaderCircle,
  Plus,
  Feather,
  History,
  ArrowUp,
  CircleUserRound,
  ChevronDown,
  Layers,
  Settings2,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/Button";
import { SOP_ROUTES } from "@/routes/navigation";
import { useWorkspaceStore } from "@/stores";
import { CONTENT_KIND_META, contentKindLabel, type ContentKind } from "@/types/content";
import { PlatformsPage } from "../platforms";
import { ContentEditor } from "../studio/components/ContentEditor";
import { fresh } from "./model";
import { useDesk } from "./useDesk";
import { Publishing } from "./Publishing";

export function Workbench() {
  const workspace = useWorkspaceStore((s) => s.workspace);
  const choose = useWorkspaceStore((s) => s.chooseWorkspace);
  return workspace ? (
    <Desk key={workspace.path} path={workspace.path} />
  ) : (
    <div className="m-auto p-10">
      <h1 className="mb-4 text-xl">AI 工作台</h1>
      <Button onClick={() => void choose()}>选择工作区以保存稿件和记录</Button>
    </div>
  );
}

const field = "min-w-0 rounded-full border border-line bg-surface px-3 py-2 text-xs";
const panel = "rounded-[20px] border border-line bg-surface p-5";
function Desk({ path }: { path: string }) {
  const d = useDesk(path);
  const { run, update, task, work, editor, busy, provider, account } = d;
  const [manage, setManage] = useState(false);
  const [adapter, setAdapter] = useState("");
  const review = Boolean(work?.metrics.length);
  const locked = Boolean(busy || run.taskId);
  const canWrite = !run.taskId || review;
  const selectedAdapter = d.adapters.find((a) => a.id === adapter);

  const [history, setHistory] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  useEffect(() => {
    setFocus(null);
    setManage(false);
    setAdapter("");
  }, [run.id, run.contentId, run.taskId, work?.id]);
  const view = busy ? d.stage : (focus ?? d.stage);
  const initial = !run.contentId && !manage;
  const showComposer = canWrite && (review ? view === 4 : view === 1 || view === 0);
  const maxStep = work ? 4 : task?.status === "SUCCESS" ? 3 : run.taskId ? 2 : 1;
  const finished = Boolean(run.report);
  const percent = finished ? 100 : d.stage * 20;
  return (
    <main className="desk h-full overflow-y-auto text-ink">
      <div className="desk-inner">
        <header className="desk-header flex items-center gap-2">
          <h1 className="mr-auto flex items-center gap-2 font-semibold">
            <Feather size={20} /> AI 工作台
          </h1>
          <Button size="sm" variant="ghost" onClick={() => setHistory(true)}>
            <History size={15} />
            历史记录
          </Button>
          <Button
            size="sm"
            disabled={!!busy}
            onClick={() => {
              d.choose(fresh());
              setFocus(null);
              setManage(false);
            }}
          >
            <Plus size={14} />
            新建流程
          </Button>
        </header>
        <nav aria-label="创作发布进度">
          <div
            className="sr-only"
            role="progressbar"
            aria-label="流程进度"
            aria-valuenow={percent}
            aria-valuetext={SOP_ROUTES[d.stage].label + " · " + d.labels[d.stage]}
          />
          <ol className="desk-track">
            {SOP_ROUTES.map((s, i) => {
              const current = i === d.stage;
              const done = i === 0 ? d.labels[0] === "已登录" : i === 4 ? finished : i < d.stage;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    aria-pressed={view === i}
                    disabled={i > maxStep || !!busy}
                    title={d.labels[i]}
                    className={done ? "done" : ""}
                    onClick={() => {
                      setFocus(i === d.stage && i !== 0 ? null : i);
                      setManage(i === 0);
                    }}
                  >
                    <span>
                      {busy && current ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : done ? (
                        <Check size={14} />
                      ) : (
                        String(i + 1).padStart(2, "0")
                      )}
                    </span>
                    {s.label}
                    {current && !busy && !initial && <small>{d.labels[i]}</small>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="space-y-4">
          {initial && !busy ? (
            <div className="desk-hero">
              <h2>今天想创作什么？</h2>
              <Landscape />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm" role="status">
              <span
                className={
                  "h-2 w-2 shrink-0 rounded-full bg-accent " + (busy ? "animate-pulse" : "")
                }
              />
              <span className="truncate">
                {busy ||
                  [account?.alias, run.title].filter(Boolean).join(" · ") ||
                  d.labels[d.stage]}
              </span>
              {focus !== null && (
                <Button
                  className="ml-auto"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFocus(null);
                    setManage(false);
                  }}
                >
                  回到当前步骤
                </Button>
              )}
            </div>
          )}
          {(showComposer || view === 0) && (
            <section className="desk-composer">
              {showComposer && (
                <textarea
                  aria-label="创作指令"
                  disabled={!!busy}
                  className="min-h-24 w-full resize-y bg-transparent text-base leading-7 outline-none placeholder:text-ink-muted"
                  value={run.prompt}
                  placeholder={
                    review
                      ? "根据这篇作品的数据，给出下一篇选题建议…"
                      : editor
                        ? "继续修改，例如把开头缩短，保留事实，补充三个话题…"
                        : "写下你的想法，或贴入一段想改写的内容…"
                  }
                  onChange={(e) => update({ prompt: e.target.value })}
                />
              )}
              <div className="desk-toolbar">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="desk-choice">
                    <CircleUserRound size={16} />
                    <span className="max-w-[170px] truncate">
                      {account ? account.platformName + " · " + account.alias : "选择账号"}
                    </span>
                    <ChevronDown size={13} />
                    <select
                      aria-label="目标账号"
                      className={field + " max-w-[230px]"}
                      disabled={locked}
                      value={run.accountId}
                      onChange={(e) => {
                        const a = d.accounts.find((x) => x.id === e.target.value);
                        update(
                          { accountId: e.target.value },
                          a ? "选择账号 · " + a.platformName + " · " + a.alias : "暂不指定账号",
                        );
                      }}
                    >
                      <option value="">选择账号</option>
                      {d.accounts
                        .filter((a) => a.enabled !== false)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.platformName} · {a.alias}
                          </option>
                        ))}
                    </select>
                  </label>
                  <span aria-hidden="true" className="h-4 w-px bg-line" />
                  <label className="desk-choice">
                    <Layers size={16} />
                    {contentKindLabel(run.kind)}
                    <ChevronDown size={13} />
                    <select
                      className={field}
                      aria-label="内容形态"
                      value={run.kind}
                      disabled={locked || !!run.contentId}
                      onChange={(e) =>
                        update(
                          { kind: e.target.value as ContentKind },
                          "选择" + contentKindLabel(e.target.value as ContentKind),
                        )
                      }
                    >
                      {CONTENT_KIND_META.map((k) => (
                        <option value={k.kind} key={k.kind}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    title={manage ? "收起账号" : "管理账号"}
                    aria-label={manage ? "收起账号" : "管理账号"}
                    className="w-8 px-0 text-ink-muted"
                    size="sm"
                    variant="ghost"
                    disabled={!!busy}
                    onClick={() => {
                      setManage(!manage);
                      if (!manage) update({}, "打开账号管理");
                    }}
                  >
                    <Settings2 size={16} />
                  </Button>
                </div>

                {showComposer && (
                  <>
                    {" "}
                    {provider?.configured ? (
                      <Button
                        className="desk-submit"
                        variant="primary"
                        disabled={!!busy || (!review && !run.prompt.trim())}
                        onClick={() => {
                          setFocus(null);
                          setManage(false);
                          void d.generate(review);
                        }}
                      >
                        {review ? "生成复盘" : editor ? "修改主稿" : "生成主稿"}
                        <ArrowUp size={15} />
                      </Button>
                    ) : (
                      <Link to="/settings/ai" className="text-sm underline">
                        配置 AI 模型
                      </Link>
                    )}
                  </>
                )}
              </div>
              {manage && (
                <div className="mb-4 h-[480px] overflow-auto rounded-xl border border-line">
                  <PlatformsPage />
                </div>
              )}
              {account && !d.target?.selectable && !task && (
                <p className="mb-3 text-xs text-warn">
                  {d.target?.reason || "请先在账号管理中核验账号，可继续撰写主稿。"}
                </p>
              )}
            </section>
          )}
          {showComposer && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-ink-muted">
              <span>
                {isTauri()
                  ? provider
                    ? provider.name + " · " + provider.model
                    : "未配置模型"
                  : "演示模式 · 仅回填输入文本"}
              </span>
              <span>
                {review ? "发送指令和指标给模型" : "指令与稿件文字将发送给模型"} · 发布前需确认
              </span>
            </div>
          )}
          {(d.error || d.warning) && (
            <p role="alert" className="text-sm text-err">
              {d.error || d.warning}
            </p>
          )}
          {view === 1 && !!run.contentId && (
            <section id="stage-1" className={panel}>
              <Heading n={1} />
              {task ? (
                <div className="space-y-2">
                  <h3 className="font-medium">{task.title}</h3>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{task.body}</p>
                  <p className="text-xs text-ink-muted">
                    {task.tags.map((t) => "#" + t).join(" ")} · 素材 {task.media.length} 件
                  </p>
                </div>
              ) : editor ? (
                <>
                  <fieldset disabled={!!busy} className="min-w-0">
                    <ContentEditor preview={false} />
                  </fieldset>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                    <Button
                      disabled={!!busy}
                      onClick={() =>
                        void d.execute(1, "保存主稿", async () => {
                          if (!(await d.studio.save())) throw Error("主稿未保存");
                          update(
                            { title: editor.title },
                            "保存主稿",
                            editor.title + "\n" + (editor.body || editor.summary),
                          );
                        })
                      }
                    >
                      {d.studio.saveState === "saved" ? "已保存" : "保存主稿"}
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!!busy || !d.target?.selectable || d.studio.saveState === "saving"}
                      onClick={() => void d.queue()}
                    >
                      生成平台稿并创建发布任务
                    </Button>
                  </div>
                </>
              ) : (
                <Hint
                  text={
                    run.contentId
                      ? "正在读取主稿，请检查工作区内的原稿是否存在。"
                      : "生成的标题、正文和标签会自动填入这里，可继续编辑和添加素材。"
                  }
                />
              )}
            </section>
          )}
          {view === 2 && (
            <section id="stage-2" className={panel}>
              <Heading n={2} />
              {task ? (
                <Publishing key={task.id} task={task} log={(message) => update({}, message)} />
              ) : (
                <Hint
                  text={
                    run.taskId
                      ? "未读取到对应任务，请检查发布中心。"
                      : "确认主稿和账号后，在这里预览、发布或安排时间。"
                  }
                />
              )}
            </section>
          )}
          {view === 3 && (
            <section id="stage-3" className={panel}>
              <Heading n={3} />
              {work ? (
                <p className="break-words text-sm">
                  {work.title} · {new Date(work.publishedAt).toLocaleString()}
                  <br />
                  {work.url}
                </p>
              ) : (
                <Hint
                  text={
                    task?.externalId
                      ? "已收到作品编号 " + task.externalId + "，等待同步归档。"
                      : "发布成功后按账号和作品编号匹配回执。"
                  }
                />
              )}
              {task?.status === "SUCCESS" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    className={field}
                    aria-label="同步适配器"
                    value={adapter}
                    onChange={(e) => setAdapter(e.target.value)}
                  >
                    <option value="">
                      {d.adapters.length ? "选择同步适配器" : "暂无可读取作品的适配器"}
                    </option>
                    {d.adapters.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    disabled={!!busy || !account || !selectedAdapter}
                    onClick={() => void d.sync(adapter)}
                  >
                    同步作品与指标
                  </Button>
                </div>
              )}
            </section>
          )}
          {view === 4 && (
            <section id="stage-4" className={panel}>
              <Heading n={4} />
              {review ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  {work?.metrics.map((m) => (
                    <div key={m.id} className="rounded-lg bg-surface-soft p-3 text-sm">
                      {m.metricName}
                      <strong className="block text-xl">
                        {m.value} {m.unit}
                      </strong>
                      <span className="text-xs text-ink-muted">{m.snapshotDay}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <Hint text="尚无这篇作品的指标快照。同步后可让 AI 分析表现。" />
                  <Button size="sm" onClick={() => setFocus(3)}>
                    查看作品与同步选项
                  </Button>
                </div>
              )}
              {run.report && (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{run.report}</p>
              )}
            </section>
          )}
        </div>
        <Dialog open={history} onOpenChange={setHistory}>
          <DialogContent className="max-h-[80vh] gap-4 overflow-y-auto">
            <DialogTitle>流程历史</DialogTitle>
            <DialogDescription>按工作区保存在本机。选择一条流程可继续处理。</DialogDescription>
            <select
              aria-label="切换历史流程"
              className={field + " w-full"}
              disabled={!!busy}
              value={run.id}
              onChange={(e) => d.choose(d.runs.find((r) => r.id === e.target.value)!)}
            >
              {d.runs.map((r, i) => (
                <option key={r.id} value={r.id}>
                  {r.title || r.prompt.slice(0, 18) || "新流程 " + (d.runs.length - i)} ·{" "}
                  {contentKindLabel(r.kind)}
                </option>
              ))}
            </select>
            <ol className="space-y-4" aria-live="polite">
              {run.events.map((event, i) => (
                <li
                  className="border-l border-line pl-3 text-sm"
                  key={event.time + "-" + (run.events.length - i)}
                >
                  <time className="text-xs text-ink-muted">
                    {new Date(event.time).toLocaleString()}
                  </time>
                  <p>{event.message}</p>
                  {event.text && (
                    <details className="mt-1 text-xs text-ink-muted">
                      <summary className="cursor-pointer">查看内容</summary>
                      <p className="mt-2 whitespace-pre-wrap break-words leading-5">{event.text}</p>
                    </details>
                  )}
                </li>
              ))}
            </ol>
            {!run.events.length && (
              <Hint text="发送指令后，操作时间、生成内容与任务状态会按时间倒序保留。" />
            )}

            <Button onClick={() => setHistory(false)}>返回工作台</Button>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}
function Heading({ n }: { n: number }) {
  const step = SOP_ROUTES[n];
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-semibold">{step.label}</h2>
      <Link className="flex items-center gap-1 text-xs text-ink-muted" to={step.path}>
        查看详情
        <ArrowUpRight size={13} />
      </Link>
    </div>
  );
}
function Hint({ text }: { text: string }) {
  return <p className="text-sm leading-6 text-ink-muted">{text}</p>;
}
