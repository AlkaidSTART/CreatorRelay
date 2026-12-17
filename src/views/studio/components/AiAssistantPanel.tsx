import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  aiOperationTarget,
  buildAiMetadata,
  operationsForKind,
  useAiStore,
} from "../../../stores/aiStore";
import { useStudioStore } from "../../../stores/studioStore";
import { useUiStore } from "../../../stores/uiStore";
import type { AiGenerateRequest, AiGenerateResult, AiOperation } from "../../../types/ai";
import { Button } from "../../../components/Button";
import { Copy, RotateCcw, X } from "../../../components/Icons";
import { Select } from "../../../components/Select";
import { StatusText } from "../../../components/StatusText";

interface UndoState {
  target: "title" | "summary" | "body";
  previous: string;
}

export function AiAssistantPanel() {
  const navigate = useNavigate();
  const editor = useStudioStore((state) => state.editor);
  const updateEditor = useStudioStore((state) => state.updateEditor);
  const providers = useAiStore((state) => state.providers);
  const initialize = useAiStore((state) => state.initialize);
  const generate = useAiStore((state) => state.generate);
  const busyAction = useAiStore((state) => state.busyAction);
  const showToast = useUiStore((state) => state.showToast);
  const [providerId, setProviderId] = useState("");
  const [pendingOperation, setPendingOperation] = useState<AiOperation | null>(null);
  const [instruction, setInstruction] = useState("");
  const [includeTitle, setIncludeTitle] = useState(true);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeBody, setIncludeBody] = useState(false);
  const [includeMedia, setIncludeMedia] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<AiGenerateResult | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (!providerId) {
      const preferred =
        providers.find((provider) => provider.isDefault && provider.configured) ??
        providers.find((provider) => provider.configured) ??
        providers[0];
      if (preferred) setProviderId(preferred.id);
    }
  }, [providers, providerId]);

  const operations = useMemo(() => (editor ? operationsForKind(editor.kind) : []), [editor]);
  const provider = providers.find((item) => item.id === providerId) ?? null;

  if (!editor) return null;
  const activeEditor = editor;

  function chooseOperation(operation: AiOperation) {
    const target = aiOperationTarget(operation);
    setPendingOperation(operation);
    setIncludeTitle(target !== "body");
    setIncludeSummary(target !== "body");
    setIncludeBody(target === "body");
    setIncludeMedia(editor?.kind === "video" || editor?.kind === "imageText");
    setInstruction("");
    setResult(null);
    setUndo(null);
  }

  const request: AiGenerateRequest | null =
    pendingOperation && provider
      ? {
          providerId: provider.id,
          operation: pendingOperation,
          contentKind: editor.kind,
          title: includeTitle ? editor.title : "",
          context: [
            includeTitle && editor.title ? `标题：${editor.title}` : "",
            includeSummary && editor.summary ? `摘要/短文案：${editor.summary}` : "",
            includeBody && editor.body ? `正文：\n${editor.body}` : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
          mediaMetadata: includeMedia ? buildAiMetadata(editor.media) : [],
          instruction: instruction.trim() || null,
        }
      : null;

  async function runGeneration() {
    if (!request) return;
    const generated = await generate(request);
    if (generated) {
      setResult(generated);
      setConfirmOpen(false);
      showToast("AI 结果已生成");
    }
  }

  function applyResult() {
    if (!result || !pendingOperation) return;
    const target = aiOperationTarget(pendingOperation);
    const previous =
      target === "title"
        ? activeEditor.title
        : target === "summary"
          ? activeEditor.summary
          : activeEditor.body;
    if (target === "title") updateEditor({ title: result.content });
    if (target === "summary") updateEditor({ summary: result.content });
    if (target === "body") updateEditor({ body: result.content });
    setUndo({ target, previous });
    setResult(null);
    showToast("已应用 AI 结果");
  }

  function undoResult() {
    if (!undo) return;
    if (undo.target === "title") updateEditor({ title: undo.previous });
    if (undo.target === "summary") updateEditor({ summary: undo.previous });
    if (undo.target === "body") updateEditor({ body: undo.previous });
    setUndo(null);
    showToast("已撤销本次 AI 操作");
  }

  if (!provider || !provider.configured) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-ink-secondary">尚未配置 BYOK 模型</p>
        <Button variant="primary" size="md" onClick={() => navigate("/settings/ai")}>
          前往 AI 模型配置
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-line px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">AI 辅助</span>
          <StatusText tone="ok">BYOK</StatusText>
        </div>
        <div>
          <label htmlFor="studio-ai-provider" className="mb-1 block text-xs text-ink-muted">
            当前模型
          </label>
          <Select
            id="studio-ai-provider"
            size="sm"
            value={providerId}
            onChange={(event) => setProviderId(event.target.value)}
            className="w-full"
          >
            {providers.map((item) => (
              <option key={item.id} value={item.id} disabled={!item.configured}>
                {item.name} · {item.model}
                {item.configured ? "" : "（未配置 Key）"}
              </option>
            ))}
          </Select>
          <p className="mt-1 truncate text-xs text-ink-muted">{provider.baseUrl}</p>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="divide-y divide-line border-y border-line">
          {operations.map((operation) => (
            <button
              key={operation.operation}
              type="button"
              onClick={() => chooseOperation(operation.operation)}
              className={`block w-full cursor-pointer px-2 py-3 text-left transition-colors ${
                pendingOperation === operation.operation ? "bg-accent-soft" : "hover:bg-hover/40"
              }`}
            >
              <div className="text-sm font-medium text-ink">{operation.label}</div>
              <div className="mt-1 text-xs text-ink-muted">{operation.description}</div>
            </button>
          ))}
        </div>

        {undo && (
          <Button variant="secondary" size="sm" className="w-full" onClick={undoResult}>
            <RotateCcw size={12} /> 撤销本次操作
          </Button>
        )}

        {result && (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink">
                AI 结果 ({result.providerName} · {result.model})
              </span>
              <button
                type="button"
                aria-label="丢弃 AI 结果"
                onClick={() => setResult(null)}
                className="cursor-pointer text-ink-muted hover:text-err"
              >
                <X size={13} />
              </button>
            </div>
            <textarea
              readOnly
              value={result.content}
              className="min-h-32 w-full resize-y rounded-sm border border-line-strong bg-surface p-2 text-xs text-ink"
            />
            <div className="flex gap-2">
              <Button
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={applyResult}
                disabled={pendingOperation === "contentCheck"}
              >
                {pendingOperation === "contentCheck" ? "检查结果仅供查看" : "应用结果"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(result.content);
                  showToast("AI 结果已复制");
                }}
              >
                <Copy size={12} />
              </Button>
            </div>
          </div>
        )}
      </div>

      {pendingOperation && !confirmOpen && !result && (
        <div className="border-t border-line p-3">
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => setConfirmOpen(true)}
            disabled={!request || busyAction === "generate"}
          >
            查看发送内容并确认
          </Button>
        </div>
      )}

      {confirmOpen && request && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmOpen(false);
          }}
        >
          <div className="max-h-[88vh] w-[min(640px,100%)] overflow-y-auto border border-line-strong bg-surface p-6 shadow-overlay">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-md font-medium text-ink">确认发送到模型服务商</h3>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted hover:bg-hover hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 divide-y divide-line border-y border-line text-xs">
              <div className="flex justify-between py-2">
                <span className="text-ink-muted">内容形态</span>
                <span className="text-ink">{editor.kind}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-ink-muted">模型</span>
                <span className="text-ink">
                  {provider.name} · {provider.model}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              {[
                ["包含标题", includeTitle, setIncludeTitle],
                ["包含摘要/短文案", includeSummary, setIncludeSummary],
                ["包含正文", includeBody, setIncludeBody],
                ["包含素材元数据", includeMedia, setIncludeMedia],
              ].map(([label, checked, setter]) => (
                <label
                  key={String(label)}
                  className="flex cursor-pointer items-center gap-2 border border-line px-2 py-2"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checked)}
                    onChange={(event) => (setter as (value: boolean) => void)(event.target.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  {String(label)}
                </label>
              ))}
            </div>

            {(pendingOperation === "custom" || pendingOperation === "tone") && (
              <div className="mt-4">
                <label htmlFor="ai-extra-inst" className="mb-1 block text-xs text-ink-muted">
                  附加要求
                </label>
                <textarea
                  id="ai-extra-inst"
                  value={instruction}
                  onChange={(event) => setInstruction(event.target.value)}
                  placeholder="例如：转换为更直接的技术语气"
                  className="min-h-16 w-full rounded-sm border border-line-strong bg-canvas p-2 text-xs text-ink outline-none focus:border-accent"
                />
              </div>
            )}

            <div className="mt-4">
              <span className="text-xs font-medium text-ink-secondary">实际发送载荷</span>
              <pre className="mt-2 max-h-52 overflow-auto border border-line bg-canvas p-3 text-xs text-ink-secondary">
                {JSON.stringify(request, null, 2)}
              </pre>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setConfirmOpen(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => void runGeneration()}
                disabled={busyAction === "generate"}
              >
                {busyAction === "generate" ? "生成中..." : "确认并发送"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
