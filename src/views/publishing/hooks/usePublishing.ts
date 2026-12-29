import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { useNavigate } from "react-router";
import { useExtensionBridge } from "@/features/creator-center/extensionBridgeClient";
import { useOperationsStore, useUiStore } from "@/stores";
import type { PublishTask, ResolveUncertainInput } from "@/types/operations";
import { platformHomeUrl } from "@/utils/operations";
import { type TaskFilter, matchesTaskFilter } from "../model";

export const DISMISSED_EXTENSION_NOTICES_KEY = "creatorrelay.publishing.dismissedExtensionNotices";

function readDismissedExtensionNotices(): string[] {
  try {
    const parsed = JSON.parse(
      globalThis.localStorage?.getItem(DISMISSED_EXTENSION_NOTICES_KEY) ?? "[]",
    ) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeDismissedExtensionNotices(ids: string[]) {
  try {
    globalThis.localStorage?.setItem(DISMISSED_EXTENSION_NOTICES_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // Ignore storage access errors.
  }
}

export function usePublishing() {
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);
  const tasks = useOperationsStore((state) => state.tasks);
  const preview = useOperationsStore((state) => state.preview);
  const initialize = useOperationsStore((state) => state.initialize);
  const loadTasks = useOperationsStore((state) => state.loadTasks);
  const watchPosts = tasks.some(
    (t) =>
      t.platformId === "xiaohongshu" &&
      t.status === "NEEDS_MANUAL_ACTION" &&
      t.contentKind === "imageText",
  );
  useEffect(() => {
    if (!watchPosts) return;
    const timer = window.setInterval(() => void loadTasks(), 3500);
    return () => window.clearInterval(timer);
  }, [watchPosts, loadTasks]);
  const prepareTask = useOperationsStore((state) => state.prepareTask);
  const confirmTask = useOperationsStore((state) => state.confirmTask);
  const cancelTask = useOperationsStore((state) => state.cancelTask);
  const retryTask = useOperationsStore((state) => state.retryTask);
  const updateTaskSchedule = useOperationsStore((state) => state.updateTaskSchedule);
  const runDueTasks = useOperationsStore((state) => state.runDueTasks);
  const exportManualPackage = useOperationsStore((state) => state.exportManualPackage);
  const completeManualTask = useOperationsStore((state) => state.completeManualTask);
  const resolveUncertainTask = useOperationsStore((state) => state.resolveUncertainTask);
  const resumeAccountTasks = useOperationsStore((state) => state.resumeAccountTasks);
  const clearPreview = useOperationsStore((state) => state.clearPreview);
  const { status: extensionStatus, refresh: refreshExtension } = useExtensionBridge(3000);
  const [filter, setFilter] = useState<TaskFilter>("ALL");
  const [manualTask, setManualTask] = useState<PublishTask | null>(null);
  const [resolveTask, setResolveTask] = useState<PublishTask | null>(null);
  const [extensionTask, setExtensionTask] = useState<PublishTask | null>(null);
  const [scheduleTask, setScheduleTask] = useState<PublishTask | null>(null);
  const [scheduleValue, setScheduleValue] = useState("");
  const [externalId, setExternalId] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [dismissedNoticeIds, setDismissedNoticeIds] = useState<string[]>(readDismissedExtensionNotices);

  useEffect(() => {
    void initialize();
    void loadTasks();
  }, [initialize, loadTasks]);

  const visibleTasks = useMemo(
    () => tasks.filter((task) => matchesTaskFilter(task, filter)),
    [filter, tasks],
  );

  const extensionNotices = useMemo(() => {
    const recent = extensionStatus?.operations?.recent ?? [];
    const dismissed = new Set(dismissedNoticeIds);
    return recent
      .filter(
        (job) =>
          (job.outcome === "unknown" || job.outcome === "waiting" || job.outcome === "rejected") &&
          !dismissed.has(job.request),
      )
      .slice(0, 3)
      .map((job) => ({
        job,
        task: job.taskId ? tasks.find((task) => task.id === job.taskId) : undefined,
      }));
  }, [dismissedNoticeIds, extensionStatus, tasks]);

  function dismissExtensionNotice(requestId: string) {
    setDismissedNoticeIds((current) => {
      if (current.includes(requestId)) return current;
      const next = [...current, requestId];
      writeDismissedExtensionNotices(next);
      return next;
    });
  }

  function dismissAllExtensionNotices() {
    const ids = extensionNotices.map(({ job }) => job.request);
    if (!ids.length) return;
    setDismissedNoticeIds((current) => {
      const next = Array.from(new Set([...current, ...ids]));
      writeDismissedExtensionNotices(next);
      return next;
    });
  }

  async function handlePreview(task: PublishTask) {
    setWorking(true);
    try {
      const result = await prepareTask(task.id);
      if (result && !result.validation.ok) {
        showToast("发布前检查未通过，请先处理预览中的问题");
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleCompose(task: PublishTask, retryAfterCheck?: string) {
    try {
      await invoke("extension_control", {
        action: "compose:" + JSON.stringify({ taskId: task.id, version: task.contentVersion, retryAfterCheck }),
      });
      showToast("已创建请求，等待扩展接收。请保持桌面端开启。");
      await loadTasks();
    } catch (error) {
      showToast(String(error));
    }
  }

  async function handleConfirm(compose = false) {
    if (!preview?.confirmationToken) return;
    setConfirming(true);
    try {
      const task = await confirmTask(preview.taskId, preview.confirmationToken);
      if (task) {
        if (compose && task.status === "NEEDS_MANUAL_ACTION") return await handleCompose(task);
        showToast(
          task.status === "SUCCESS"
            ? "发布成功，外部作品已归档"
            : task.status === "SCHEDULED"
              ? "已进入定时发布队列"
              : "已确认最终内容包，可继续人工发布",
        );
      }
    } finally {
      setConfirming(false);
    }
  }

  async function handleOpenPlatform(task: PublishTask) {
    try {
      await openUrl(platformHomeUrl(task.platformId));
    } catch (error) {
      showToast(`无法打开平台：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleStartManual(task: PublishTask) {
    const result = await exportManualPackage(task.id);
    if (!result) return;
    try {
      await openPath(result.directory);
    } catch (error) {
      showToast(
        `发布包已生成，但无法打开文件夹：${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    try {
      await openUrl(platformHomeUrl(task.platformId));
      showToast("发布包和平台已打开。请手动上传素材、填写内容并由你本人提交；发布后点“回传结果”。");
    } catch (error) {
      showToast(
        `发布包已打开，但无法打开平台：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async function handleOpenResult(task: PublishTask) {
    if (!task.externalUrl) {
      showToast(task.externalId ? `外部作品 ID：${task.externalId}` : "平台未返回外部链接");
      return;
    }
    try {
      await openUrl(task.externalUrl);
    } catch (error) {
      showToast(`无法打开作品：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleManualComplete(event: React.FormEvent) {
    event.preventDefault();
    if (!manualTask) return;
    const task = await completeManualTask(manualTask.id, {
      externalId: externalId.trim() || null,
      externalUrl: externalUrl.trim() || null,
    });
    if (task) {
      showToast("人工发布结果已归档");
      setManualTask(null);
      setExternalId("");
      setExternalUrl("");
    }
  }

  async function handleResolve(input: ResolveUncertainInput) {
    if (!resolveTask) return;
    const task = await resolveUncertainTask(resolveTask.id, input);
    if (task) {
      showToast("已记录人工核对结果");
      setResolveTask(null);
      setExternalId("");
      setExternalUrl("");
    }
  }

  return {
    navigate,
    showToast,
    runDueTasks,
    taskFilters: { tasks, filter, setFilter },
    publishTaskList: {
      extensionStatus,
      navigate,
      showToast,
      cancelTask,
      retryTask,
      resumeAccountTasks,
      setManualTask,
      setResolveTask,
      setExtensionTask,
      setScheduleTask,
      setScheduleValue,
      setExternalId,
      setExternalUrl,
      working,
      openMenuId,
      setOpenMenuId,
      visibleTasks,
      handlePreview,
      handleOpenPlatform,
      handleStartManual,
      handleCompose,
      handleOpenResult,
    },
    publishPreviewModal: {
      showToast,
      preview,
      cancelTask,
      clearPreview,
      confirming,
      handleConfirm,
    },
    manualCompleteModal: {
      manualTask,
      setManualTask,
      externalId,
      setExternalId,
      externalUrl,
      setExternalUrl,
      handleManualComplete,
    },
    resolveTaskModal: {
      resolveTask,
      setResolveTask,
      externalId,
      setExternalId,
      externalUrl,
      setExternalUrl,
      handleResolve,
    },
    extensionTaskModal: {
      task: extensionTask,
      status: extensionStatus,
      onClose: () => setExtensionTask(null),
      onRefresh: () => void refreshExtension(),
      onOpenPlatforms: () => {
        setExtensionTask(null);
        navigate("/platforms");
      },
    },
    extensionNotices,
    dismissExtensionNotice,
    dismissAllExtensionNotices,
    scheduleModal: {
      showToast,
      updateTaskSchedule,
      scheduleTask,
      setScheduleTask,
      scheduleValue,
      setScheduleValue,
      handlePreview,
    },
  };
}
