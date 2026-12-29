import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";
import type { StatusTone } from "@/components/StatusText";
import type { McpAuthorizationPreview, McpCallResult } from "@/types/mcp";

export interface ExtensionTaskRef {
  id: string;
  version: string;
  noteId: string | null;
  title: string;
}

export interface ExtensionRecentJob {
  request: string;
  operation: string;
  taskId: string;
  outcome: string;
  page: number;
  nextPage: number | null;
}

export interface ExtensionOperationsData {
  accountId: string;
  alias: string;
  target: string;
  page: number;
  tasks: ExtensionTaskRef[];
  recent: ExtensionRecentJob[];
}

export interface ExtensionIdentity {
  uid: string;
  nickname: string;
  seen: number;
  confirmed: boolean;
}

export interface ExtensionBridgeStatus {
  uploads?: { task: string; request: string; state: string; stage: string | null }[];
  operations?: ExtensionOperationsData | null;
  paired: boolean;
  online: boolean;
  pending: boolean;
  expired: boolean;
  verified: number | null;
  identity: ExtensionIdentity | null;
}

export const EXTENSION_NOTE_ID_RE = /^[a-f0-9]{24}$/;

export const EXTENSION_OPERATIONS = {
  sync: "同步笔记",
  fill: "填入标题和正文",
  draft: "检查填写",
  reconcile: "按作品 ID 核对",
} as const;

export type ExtensionOp = keyof typeof EXTENSION_OPERATIONS;

export const EXTENSION_OUTCOMES: Record<string, string> = {
  waiting: "待扩展确认，尚未收到结果",
  unknown: "结果未知，请人工核对",
  synced: "作品已同步",
  filled: "已填写，未核实提交",
  edited: "已编辑，未核实提交",
  submitted: "平台已提交，未核实公开",
  review: "审核中",
  public: "平台显示已公开，请核对后手动完成",
  rejected: "回传已隔离，请核对任务和账号",
};

export function extensionOperationLabel(operation: string): string {
  if (operation === "compose") return "上传图文";
  return EXTENSION_OPERATIONS[operation as ExtensionOp] ?? operation;
}

export function extensionOutcomeLabel(outcome: string): string {
  return EXTENSION_OUTCOMES[outcome] ?? outcome;
}

export function extensionOutcomeTone(outcome: string): StatusTone {
  if (outcome === "synced" || outcome === "public") return "ok";
  if (outcome === "rejected") return "err";
  if (outcome === "unknown" || outcome === "review" || outcome === "filled" || outcome === "edited")
    return "warn";
  return "muted";
}

export function isExtensionIdentityFresh(
  identity: ExtensionIdentity | null,
  nowSec = Date.now() / 1000,
) {
  return Boolean(identity?.confirmed && identity.seen > nowSec - 300);
}

export interface PendingExtensionRequest {
  preview: McpAuthorizationPreview;
  args: Record<string, unknown>;
  description: string;
}

export async function previewExtensionRequest(
  args: Record<string, unknown>,
  description: string,
): Promise<PendingExtensionRequest> {
  const preview = await invoke<McpAuthorizationPreview>("mcp_preview_tool_call", {
    request: { toolName: "creator_extension_request", arguments: args, threadId: null },
  });
  if (preview.fieldErrors.length) {
    throw Error(preview.fieldErrors.map((f) => f.message).join("。"));
  }
  if (!preview.authorizationToken) {
    throw Error("未获取本次操作的确认令牌");
  }
  return { preview, args, description };
}

export async function confirmExtensionRequest(pending: PendingExtensionRequest): Promise<void> {
  const { preview, args } = pending;
  const result = await invoke<McpCallResult>("mcp_call_tool", {
    request: {
      callId: preview.callId,
      toolName: preview.toolName,
      arguments: args,
      threadId: null,
      authorizationToken: preview.authorizationToken,
      timeoutMs: 30000,
    },
  });
  if (result.status !== "success") {
    throw Error(result.error?.message || result.status);
  }
}

export function useExtensionBridge(pollMs = 3000) {
  const [status, setStatus] = useState<ExtensionBridgeStatus | undefined>();
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const next = await invoke<ExtensionBridgeStatus>("extension_control", { action: "status" });
      setStatus(next);
    } catch (cause) {
      setError(String(cause));
    }
  }, []);

  const runAction = useCallback(
    async (action: string) => {
      if (!isTauri()) return undefined;
      if (action !== "status") setError("");
      try {
        if (action === "pair") {
          const result = await invoke<{ code: string }>("extension_control", { action });
          await refresh();
          return result;
        }
        const next = await invoke<ExtensionBridgeStatus>("extension_control", { action });
        setStatus(next);
        return next;
      } catch (cause) {
        setError(String(cause));
        return undefined;
      }
    },
    [refresh],
  );

  useEffect(() => {
    if (!isTauri()) return;
    void refresh();
    if (pollMs <= 0) return;
    const timer = window.setInterval(() => void refresh(), pollMs);
    return () => window.clearInterval(timer);
  }, [pollMs, refresh]);

  return { status, setStatus, error, setError, refresh, runAction };
}
