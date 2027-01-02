import { Checkbox } from "@/components/Checkbox";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/Button";
import { Plus } from "@/components/Icons";
import { StatusText } from "@/components/StatusText";
import { TextInput } from "@/components/TextInput";
import { useAiStore } from "@/stores/aiStore";
import { useUiStore } from "@/stores/uiStore";
import type { AiProvider, AiTestResult } from "@/types/ai";

const PRESETS = [
  { label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
  { label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  {
    label: "OpenAI Compatible",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "local-model",
  },
];

interface FormState {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  isDefault: boolean;
}

const emptyForm: FormState = {
  id: "",
  name: "OpenAI Compatible",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4.1-mini",
  apiKey: "",
  isDefault: true,
};

export function AiProviderSettings() {
  const providers = useAiStore((state) => state.providers);
  const initialize = useAiStore((state) => state.initialize);
  const saveProvider = useAiStore((state) => state.saveProvider);
  const deleteProvider = useAiStore((state) => state.deleteProvider);
  const setDefaultProvider = useAiStore((state) => state.setDefaultProvider);
  const testProvider = useAiStore((state) => state.testProvider);
  const busyAction = useAiStore((state) => state.busyAction);
  const showToast = useUiStore((state) => state.showToast);
  const [form, updateForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

  const [models, setModels] = useState<string[]>([]);
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const revision = useRef(0);
  function setForm(next: React.SetStateAction<FormState>) {
    const value = typeof next === "function" ? next(form) : next;
    if (
      typeof next !== "function" ||
      value.baseUrl !== form.baseUrl ||
      value.apiKey !== form.apiKey ||
      value.model !== form.model
    ) {
      revision.current++;
      setFeedback(null);
      setPending("");
      if (
        typeof next !== "function" ||
        value.baseUrl !== form.baseUrl ||
        value.apiKey !== form.apiKey
      )
        setModels([]);
    }
    updateForm(value);
  }
  async function probe(action: "discover" | "test") {
    const current = ++revision.current;
    setPending(action);
    setFeedback(null);
    const input = { ...form, id: form.id || null };
    try {
      if (!isTauri()) throw new Error("请在桌面应用中发现或测试模型，浏览器预览不会发送密钥。");
      if (action === "discover") {
        setModels([]);
        const list = await invoke<string[]>("discover_ai_models", { input });
        if (current === revision.current) setModels(list);
      } else {
        const ms = await invoke<number>("test_ai_draft", { input });
        if (current === revision.current)
          setFeedback({ ok: true, message: form.model + " 连接成功 · " + ms + " ms" });
      }
    } catch (error) {
      if (current === revision.current)
        setFeedback({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      if (current === revision.current) setPending("");
    }
  }

  useEffect(() => {
    void initialize();
  }, [initialize]);

  function editProvider(provider: AiProvider) {
    setEditing(true);
    setTestResult(null);
    setForm({
      id: provider.id,
      name: provider.name,
      baseUrl: provider.baseUrl,
      model: provider.model,
      apiKey: "",
      isDefault: provider.isDefault,
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const saved = await saveProvider({
      id: form.id || null,
      name: form.name,
      baseUrl: form.baseUrl,
      model: form.model,
      apiKey: form.apiKey || null,
      apiStyle: "openai-compatible",
      isDefault: form.isDefault,
    });
    if (saved) {
      setEditing(false);
      setForm(emptyForm);
      setTestResult(null);
    }
  }

  async function handleTest(providerId: string) {
    const result = await testProvider(providerId);
    setTestResult(result);
    if (result?.ok) showToast("模型连接测试成功");
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
          模型配置（{providers.length}）
        </h2>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditing(true);
            setForm({ ...emptyForm, isDefault: !providers.some((p) => p.isDefault) });
            setTestResult(null);
          }}
        >
          <Plus size={14} />
          添加供应商
        </Button>
      </div>

      {providers.length === 0 ? (
        <div className="flex items-center justify-between border-y border-line py-5 text-sm text-ink-muted">
          <span>尚未配置模型供应商。</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditing(true);
              setForm(emptyForm);
              setTestResult(null);
            }}
          >
            添加供应商
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-line border-t border-b border-line">
          {providers.map((provider) => (
            <div
              key={provider.id}
              className="flex flex-wrap items-center justify-between gap-4 px-1 py-4 transition-colors hover:bg-hover/35"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="truncate text-sm font-semibold text-ink">{provider.model}</span>
                  {provider.isDefault && (
                    <span className="text-xs font-medium text-accent">当前默认</span>
                  )}
                  <StatusText tone={provider.configured ? "ok" : "warn"} variant="plain">
                    {provider.configured ? "钥匙串已配置" : "缺少 API Key"}
                  </StatusText>
                </div>
                <div className="mt-1 truncate text-xs text-ink-muted">
                  {provider.name} · {provider.baseUrl}
                </div>
                {provider.lastTestStatus && (
                  <div
                    className={`mt-1 text-xs ${
                      provider.lastTestStatus === "ok" ? "text-ok" : "text-err"
                    }`}
                  >
                    最近测试：{provider.lastTestStatus === "ok" ? "成功" : provider.lastTestError}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!!busyAction}
                  onClick={() => void handleTest(provider.id)}
                >
                  {busyAction === `test:${provider.id}` ? "测试中" : "测试"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!!busyAction || provider.isDefault || !provider.configured}
                  onClick={async () => {
                    await setDefaultProvider(provider.id);
                    if (useAiStore.getState().defaultProvider()?.id === provider.id)
                      updateForm((prev) => ({ ...prev, isDefault: prev.id === provider.id }));
                  }}
                >
                  {provider.isDefault ? "使用中" : "切换为默认"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => editProvider(provider)}>
                  编辑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-err"
                  disabled={!!busyAction || (editing && form.id === provider.id)}
                  onClick={() => void deleteProvider(provider.id)}
                >
                  删除
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {testResult && (
        <div>
          <StatusText tone={testResult.ok ? "ok" : "err"} variant="plain">
            {testResult.message}
            {testResult.ok ? ` · ${testResult.latencyMs}ms` : ""}
          </StatusText>
        </div>
      )}

      {editing && (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4 border-t border-line pt-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
              {form.id ? "编辑供应商" : "添加供应商"}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-hover/70 hover:text-ink"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      name: preset.label,
                      apiKey: "",
                      baseUrl: preset.baseUrl,
                      model: preset.model,
                    }))
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-[120px_1fr] items-center gap-4">
              <label htmlFor="ai-name" className="text-sm text-ink-secondary">
                名称
              </label>
              <TextInput
                id="ai-name"
                size="md"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                required
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-[120px_1fr] items-start gap-4">
              <label htmlFor="ai-baseurl" className="pt-2 text-sm text-ink-secondary">
                Base URL
              </label>
              <div>
                <TextInput
                  id="ai-baseurl"
                  size="md"
                  value={form.baseUrl}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, baseUrl: event.target.value }))
                  }
                  required
                  className="w-full"
                />
                <span className="mt-1 block text-xs text-ink-muted">
                  非本地端点必须使用 HTTPS，调用路径为 /chat/completions。
                </span>
              </div>
            </div>

            <div className="grid grid-cols-[120px_1fr] items-center gap-4">
              <label htmlFor="ai-apikey" className="text-sm text-ink-secondary">
                API Key
              </label>
              <TextInput
                id="ai-apikey"
                size="md"
                type="password"
                autoComplete="off"
                value={form.apiKey}
                onChange={(event) =>
                  setForm((current) => ({ ...current, apiKey: event.target.value }))
                }
                placeholder={form.id ? "地址不变可留空，更换地址需重新输入" : "sk-..."}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-[120px_minmax(0,1fr)] items-start gap-4">
              <label htmlFor="ai-model" className="pt-2 text-sm text-ink-secondary">
                模型
              </label>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <TextInput
                    id="ai-model"
                    size="md"
                    required
                    maxLength={200}
                    className="min-w-0 flex-1"
                    placeholder="手动输入模型 ID 或从列表选择"
                    value={form.model}
                    onChange={(e) => setForm((prev) => ({ ...prev, model: e.target.value }))}
                  />
                  <Button
                    disabled={!!pending || !form.baseUrl.trim()}
                    onClick={() => void probe("discover")}
                  >
                    {pending === "discover" ? "发现中…" : "发现模型"}
                  </Button>
                  <Button
                    disabled={!!pending || !form.baseUrl.trim() || !form.model.trim()}
                    onClick={() => void probe("test")}
                  >
                    {pending === "test" ? "测试中…" : "测试模型"}
                  </Button>
                </div>
                {models.length > 0 && (
                  <select
                    aria-label="发现的模型"
                    className="w-full rounded-lg border border-line bg-transparent p-2 text-sm text-ink"
                    value={models.includes(form.model) ? form.model : ""}
                    onChange={(e) => setForm((prev) => ({ ...prev, model: e.target.value }))}
                  >
                    <option value="" disabled>
                      发现 {models.length} 个模型，点击选择
                    </option>
                    {models.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                )}
                <div role="status" className="text-xs text-ink-muted">
                  {feedback ? (
                    <StatusText tone={feedback.ok ? "ok" : "err"} variant="plain">
                      {feedback.message}
                    </StatusText>
                  ) : (
                    "测试会发送一条简短请求，可能产生费用。无需先保存。"
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-[120px_1fr] items-center gap-4">
              <span className="text-sm text-ink-secondary">默认模型</span>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                <Checkbox
                  checked={form.isDefault}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, isDefault: event.target.checked }))
                  }
                />
                保存后设为默认模型
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setEditing(false);
                setForm(emptyForm);
              }}
            >
              取消
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={!!busyAction || !!pending}>
              {busyAction === "save" ? "保存中..." : form.id ? "更新供应商" : "添加供应商"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
