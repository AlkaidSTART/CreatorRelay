import { useEffect, useState } from "react";
import { Button } from "../../../../components/Button";
import { Plus } from "../../../../components/Icons";
import { StatusText } from "../../../../components/StatusText";
import { TextInput } from "../../../../components/TextInput";
import { useAiStore } from "../../../../stores/aiStore";
import { useUiStore } from "../../../../stores/uiStore";
import type { AiProvider, AiTestResult } from "../../../../types/ai";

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
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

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
          自带模型供应商（BYOK）
        </h2>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setEditing(true);
            setForm(emptyForm);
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
                  <span className="truncate text-sm font-semibold text-ink">{provider.name}</span>
                  {provider.isDefault && (
                    <span className="text-xs font-medium text-accent">默认</span>
                  )}
                  <StatusText tone={provider.configured ? "ok" : "warn"} variant="plain">
                    {provider.configured ? "钥匙串已配置" : "缺少 API Key"}
                  </StatusText>
                </div>
                <div className="mt-1 truncate text-xs text-ink-muted">
                  {provider.baseUrl} · {provider.model}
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
                  disabled={busyAction === `test:${provider.id}`}
                  onClick={() => void handleTest(provider.id)}
                >
                  {busyAction === `test:${provider.id}` ? "测试中" : "测试"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={provider.isDefault || !provider.configured}
                  onClick={() => void setDefaultProvider(provider.id)}
                >
                  设为默认
                </Button>
                <Button variant="ghost" size="sm" onClick={() => editProvider(provider)}>
                  编辑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-err"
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

            <div className="grid grid-cols-[120px_1fr] items-center gap-4">
              <label htmlFor="ai-model" className="text-sm text-ink-secondary">
                模型
              </label>
              <TextInput
                id="ai-model"
                size="md"
                value={form.model}
                onChange={(event) =>
                  setForm((current) => ({ ...current, model: event.target.value }))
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
                placeholder={form.id ? "留空则保留现有 Key" : "sk-..."}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-[120px_1fr] items-center gap-4">
              <span className="text-sm text-ink-secondary">默认模型</span>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, isDefault: event.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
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
            <Button type="submit" variant="primary" size="md" disabled={busyAction === "save"}>
              {busyAction === "save" ? "保存中..." : form.id ? "更新供应商" : "添加供应商"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
