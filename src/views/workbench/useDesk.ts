import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  useAiStore,
  useOperationsStore,
  usePlatformStore,
  usePluginStore,
  useStudioStore,
  useWorkspaceStore,
} from "@/stores";
import { contentKindLabel } from "@/types/content";
import { browserStatus, type BrowserIdentity } from "../platforms/browserStatus";
import { buildDraftTargets } from "@/utils/contentTargets";
import { editorCopy, fresh, parseCopy, relatedWork, steps, type Run } from "./model";

export function useDesk(path: string) {
  const key = "creatorrelay.workbench.v1:" + path;
  const [runs, setRuns] = useState<Run[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {
      /* unavailable storage */
    }
    return [fresh()];
  });
  const data = useRef(runs);
  const [warning, warn] = useState("");
  const [activity, setActivity] = useState<{ stage: number; message: string } | null>(null);
  const busy = activity?.message ?? "";
  const [error, setError] = useState("");
  const [select, setSelect] = useState(runs[0].id);
  const run = runs.find((r) => r.id === select)!;
  const mounted = useRef(true);
  const studio = useStudioStore();
  const ops = useOperationsStore();
  const ai = useAiStore();
  const accounts = usePlatformStore((s) => s.accounts);
  const plugins = usePluginStore((s) => s.plugins);
  const provider = ai.defaultProvider();
  const account = accounts.find((a) => a.id === run.accountId);
  const target = buildDraftTargets(run.kind, accounts, []).find(
    (t) => t.accountId === run.accountId,
  );
  const task = ops.tasks.find(
    (t) => t.id === run.taskId && t.accountId === run.accountId && t.contentId === run.contentId,
  );
  const work = relatedWork(task, ops.works);
  const editor = run.contentId && studio.editor?.id === run.contentId ? studio.editor : null;
  const [identity, setIdentity] = useState<{ id: string; page: BrowserIdentity }>();
  useEffect(() => {
    if (!isTauri() || !account || account.platformId !== "xiaohongshu" || account.enabled === false)
      return;
    let cancelled = false,
      timer = 0;
    const refresh = async () => {
      if (!document.hidden) {
        const page = await invoke<BrowserIdentity>("xhs_browser_status", {
          accountId: account.id,
        }).catch(() => null);
        if (!cancelled) setIdentity({ id: account.id, page });
      }
      if (!cancelled) timer = window.setTimeout(refresh, 5000);
    };
    void refresh();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [account]);
  const browser =
    account && isTauri()
      ? browserStatus(account, identity?.id === account.id ? identity.page : null)
      : null;
  const labels = steps(
    run,
    browser?.label ??
      (account
        ? account.enabled === false
          ? "已停用"
          : account.status === "ACTIVE"
            ? "已登录"
            : target?.selectable
              ? "待浏览器核验"
              : "待验证"
        : "待选择"),
    task,
    work,
  );
  const stage =
    activity?.stage ??
    (work
      ? 4
      : task?.status === "SUCCESS"
        ? 3
        : run.taskId
          ? 2
          : target?.selectable || run.contentId
            ? 1
            : 0);
  if (busy) labels[stage] = busy;
  function persist(next: Run[]) {
    data.current = next;
    setRuns(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn("");
    } catch {
      warn("本地存储空间不足，本次记录仅保存在内存中。");
    }
  }
  function update(patch: Partial<Run>, message?: string, text?: string) {
    if (!mounted.current) return;
    const current = data.current.find((r) => r.id === run.id);
    if (!current) return;
    const events = message
      ? [{ time: Date.now(), message, text }, ...current.events]
      : current.events;
    persist(data.current.map((r) => (r.id === run.id ? { ...current, ...patch, events } : r)));
  }
  function choose(r: Run) {
    if (busy) return;
    setError("");
    setSelect(r.id);
    persist([
      r,
      ...data.current.filter((v) => v.id !== r.id && (v.events.length || v.prompt || v.contentId)),
    ]);
  }
  useEffect(() => {
    mounted.current = true;
    void useAiStore.getState().initialize();
    void usePlatformStore.getState().initialize();
    void usePluginStore.getState().initialize();
    void useOperationsStore.getState().initialize();
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (run.contentId && !run.taskId && useStudioStore.getState().editor?.id !== run.contentId) {
      void useStudioStore
        .getState()
        .selectPackage(run.contentId)
        .then((ok) => {
          if (!ok && data.current[0]?.id === run.id) setError("原稿加载失败，请检查工作区。");
        });
    }
    const demo = run.demoTask;
    if (!isTauri() && demo && !useOperationsStore.getState().tasks.some((t) => t.id === demo.id)) {
      useOperationsStore.setState((s) => ({ tasks: [demo, ...s.tasks] }));
    }
  }, [run.contentId, run.taskId]);
  useEffect(() => {
    if (!run.taskId) return;
    let closed = false,
      timer = 0;
    const poll = async () => {
      const o = useOperationsStore.getState();
      if (!document.hidden) {
        await o.loadTasks();
        if (
          !closed &&
          useOperationsStore
            .getState()
            .tasks.some((t) => t.id === run.taskId && t.status === "SUCCESS")
        )
          await o.loadWorks();
      }
      if (!closed) timer = window.setTimeout(poll, 3000);
    };
    void poll();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [run.taskId]);
  useEffect(() => {
    if (
      !editor ||
      run.taskId ||
      busy ||
      studio.saveState !== "saved" ||
      !editor.contentVersion ||
      editor.contentVersion === run.savedVersion
    )
      return;
    update(
      { savedVersion: editor.contentVersion, title: editor.title },
      "主稿已保存 · " + editor.media.length + " 件素材",
      [
        editor.title,
        editor.body || editor.summary,
        editor.tags.join(" "),
        ...editor.media.map((m) => m.originalName),
      ].join("\n"),
    );
  }, [editor?.contentVersion, studio.saveState, busy, run.id, run.taskId]);
  const status =
    task &&
    JSON.stringify([
      task.status,
      task.paused,
      task.scheduledAt,
      task.attemptCount,
      task.errorMessage,
      work?.id,
      work?.metrics.length,
    ]);
  useEffect(() => {
    if (status && task && data.current.find((r) => r.id === run.id)?.lastStatus !== status)
      update(
        { lastStatus: status, demoTask: isTauri() ? undefined : task },
        work ? "作品已归档 · " + work.metrics.length + " 条指标" : "发布任务 · " + labels[2],
        task.errorMessage || task.pauseReason || task.scheduledAt || undefined,
      );
  }, [status, run.id]);
  function guard() {
    if (!mounted.current || useWorkspaceStore.getState().workspace?.path !== path)
      throw Error("工作区已切换，操作已停止");
  }
  async function execute(step: number, message: string, fn: () => Promise<void>) {
    if (busy) return;
    setActivity({ stage: step, message });
    setError("");
    try {
      guard();
      await fn();
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      setError(reason);
      update({}, "操作未完成", reason);
    } finally {
      setActivity(null);
    }
  }
  async function generate(analysis = false) {
    await execute(
      analysis ? 4 : 1,
      analysis ? "正在分析作品数据" : "正在生成标题、正文和标签",
      async () => {
        if (!provider?.configured) throw Error("请先配置默认 AI 模型");
        if (run.contentId && !editor && !analysis) throw Error("请先载入主稿");
        const prompt = run.prompt.trim() || (analysis ? "分析表现并给出下一篇的建议" : "");
        if (!prompt) return;
        const context = analysis
          ? JSON.stringify(work?.metrics.map((m) => [m.metricName, m.value, m.unit, m.capturedAt]))
          : JSON.stringify({
              指令: prompt,
              原稿: editor && {
                title: editor.title,
                body: editor.body,
                summary: editor.summary,
                tags: editor.tags,
              },
            });
        update(
          {},
          provider.name +
            " · " +
            provider.model +
            " · " +
            (analysis ? "分析作品" : "创作" + contentKindLabel(run.kind)),
          prompt,
        );
        const result = await ai.generate({
          providerId: provider.id,
          operation: "custom",
          contentKind: run.kind,
          title: analysis ? (work?.title ?? "") : (editor?.title ?? ""),
          context,
          mediaMetadata: [],
          instruction: analysis
            ? "只依据所给指标，不虚构数据。" + prompt
            : "按用户指令为" +
              (account?.platformName ?? "所选平台") +
              "撰写或修改完整稿件。仅输出 JSON 对象，字段 title、body、summary 为字符串，tags 为字符串数组。不要输出代码围栏。",
        });
        guard();
        if (!result) throw Error("模型调用失败，请检查模型配置后重试");
        if (analysis) {
          const report = isTauri() ? result.content : "演示模式仅展示指标，桌面版可生成复盘。";
          update({ report, prompt: "" }, "复盘完成", report);
          return;
        }
        const copy = isTauri()
          ? parseCopy(result.content)
          : { title: prompt.slice(0, 20), body: prompt, summary: "浏览器演示稿", tags: [] };
        if (editor && useStudioStore.getState().editor !== editor)
          throw Error("生成期间主稿有变化，已保留现有编辑");
        setActivity({ stage: 1, message: "正在写入内容工作室" });
        const id = editor?.id ?? (await studio.createPackage(run.kind, copy.title))?.id;
        guard();
        if (!id || useStudioStore.getState().editor?.id !== id)
          throw Error("无法写入主稿，请检查工作区");
        studio.updateEditor(editorCopy(run.kind, copy));
        update(
          { contentId: id, title: copy.title, prompt: "" },
          "已填入主稿",
          copy.title + "\n" + copy.body,
        );
        if (!(await studio.save({ silent: true }))) throw Error("主稿尚未保存，请重试保存");
        update({ savedVersion: useStudioStore.getState().editor?.contentVersion }, "主稿已保存");
      },
    );
  }
  async function queue() {
    await execute(1, "正在创建平台稿", async () => {
      if (
        !editor ||
        !target?.selectable ||
        run.taskId ||
        useStudioStore.getState().editor !== editor
      )
        throw Error("请核对账号和主稿");
      if (!(await studio.save({ silent: true }))) throw Error("请等待主稿保存后再试");
      guard();
      if (useStudioStore.getState().editor?.id !== editor.id) throw Error("主稿已改变");
      const { platformId, platformName, accountId, accountAlias, adapterId } = target;
      const dest = { platformId, platformName, accountId, accountAlias, adapterId };
      const [draft] = await studio.createDrafts([dest]);
      guard();
      if (!draft || draft.accountId !== accountId || draft.contentId !== editor.id)
        throw Error("未能创建目标平台稿");
      update(
        { title: draft.title },
        "已创建平台稿 · " + accountAlias,
        draft.title + "\n" + draft.body,
      );
      setActivity({ stage: 2, message: "正在创建发布任务" });
      const [created] = await ops.createTasks({
        sourceType: "platformDraft",
        sourceId: draft.id,
        targets: [dest],
      });
      if (!created) throw Error("未能创建任务，请检查稿件与媒体");
      update({ taskId: created.id }, "已加入发布中心");
    });
  }
  function sync(adapterId: string) {
    return execute(3, "正在同步作品", async () => {
      if (!account || !adapterId) return;
      update({}, "请求同步作品 · " + account.alias);
      const result = await ops.syncWorks({
        accountId: account.id,
        platformId: account.platformId,
        platformName: account.platformName,
        accountAlias: account.alias,
        adapterId,
      });
      if (!result) throw Error("同步失败");
      update({}, "作品同步", result.message);
      await ops.loadWorks();
    });
  }
  return {
    run,
    runs,
    choose,
    update,
    account,
    accounts,
    provider,
    task,
    work,
    stage,
    labels,
    editor,
    studio,
    target,
    generate,
    queue,
    sync,
    busy,
    error,
    warning,
    execute,
    adapters: plugins.filter(
      (p) => p.status === "ENABLED" && p.capabilities.some((c) => c.effectiveRead === "supported"),
    ),
  };
}
