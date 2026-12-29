import { Check, Moon, Palette, Sun } from "./Icons";
import { useSlidingIndicator } from "./MotionPrimitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { useUiStore } from "../stores";
import {
  ACCENT_THEMES,
  BACKGROUND_THEMES,
  getAccentTheme,
  getBackgroundTheme,
  splitThemeId,
  type AccentThemeId,
  type BackgroundThemeId,
} from "../utils/themes";

export interface ThemeSwitcherProps {
  expanded: boolean;
}

export function ThemeSwitcher({ expanded }: ThemeSwitcherProps) {
  const theme = useUiStore((state) => state.theme);
  const setBackgroundTheme = useUiStore((state) => state.setBackgroundTheme);
  const setAccentTheme = useUiStore((state) => state.setAccentTheme);
  const showToast = useUiStore((state) => state.showToast);

  const { background, accent } = splitThemeId(theme);
  const { containerRef, indicatorRef, moveIndicator } = useSlidingIndicator(
    expanded ? background : "",
  );
  const activeBackground = getBackgroundTheme(background);
  const activeAccent = getAccentTheme(accent);
  const isDark = activeBackground.isDark;

  function handleSelectBackground(next: BackgroundThemeId) {
    if (next === background) return;
    setBackgroundTheme(next);
    showToast(`背景主题已切换为「${getBackgroundTheme(next).name}」`);
  }

  function handleSelectAccent(next: AccentThemeId) {
    if (next === accent) return;
    setAccentTheme(next);
    showToast(`颜色图标已切换为「${getAccentTheme(next).name}」`);
  }

  if (!expanded) {
    return (
      <div className="shrink-0 border-t border-line/60 px-3 pt-2 pb-3">
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`外观主题设置：${activeBackground.name}背景、${activeAccent.name}图标色`}
                  className="relative mx-auto grid h-9.5 w-9.5 cursor-pointer place-items-center rounded-full border border-transparent text-ink-secondary transition-all hover:border-border/80 hover:bg-surface/75 hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <Palette size={17} className="text-accent" />
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full ring-[1.5px] ring-sidebar"
                    style={{
                      backgroundColor: isDark ? activeAccent.darkAccent : activeAccent.lightAccent,
                    }}
                  />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">
              主题：{activeBackground.name} · {activeAccent.name}
            </TooltipContent>
          </Tooltip>

          <DropdownMenuContent side="right" align="end" sideOffset={10} className="w-48 p-1.5">
            <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.03em] text-ink-muted">
              背景主题
            </div>
            {BACKGROUND_THEMES.map((item) => {
              const selected = item.id === background;
              const Icon = item.isDark ? Moon : Sun;
              return (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => handleSelectBackground(item.id)}
                  className={selected ? "bg-secondary-container text-on-secondary-container" : ""}
                >
                  <Icon size={14} className={selected ? "text-accent" : "text-ink-muted"} />
                  <span>{item.name}</span>
                  {selected && (
                    <Check size={13} strokeWidth={2.5} className="ml-auto text-accent" />
                  )}
                </DropdownMenuItem>
              );
            })}

            <DropdownMenuSeparator />

            <div className="px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-[0.03em] text-ink-muted">
              颜色图标
            </div>
            {ACCENT_THEMES.map((item) => {
              const selected = item.id === accent;
              const swatch = isDark ? item.darkAccent : item.lightAccent;
              return (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => handleSelectAccent(item.id)}
                  className={selected ? "bg-secondary-container text-on-secondary-container" : ""}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-line-strong/80"
                    style={{ backgroundColor: swatch }}
                  />
                  <span>{item.name}</span>
                  {selected && (
                    <Check size={13} strokeWidth={2.5} className="ml-auto text-accent" />
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  return (
    <div className="shrink-0 space-y-2 border-t border-line/60 px-3 pt-2.5 pb-3">
      {/* Row 1: Background theme */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="shrink-0 text-[11px] font-medium text-ink-muted">背景主题</span>
        <div
          ref={containerRef}
          role="radiogroup"
          aria-label="选择背景主题"
          className="relative inline-flex items-center gap-0.5 rounded-full border border-border bg-surface-high p-0.5"
        >
          <span
            ref={indicatorRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="cr-tab-indicator pointer-events-none absolute top-0.5 left-0 h-6 rounded-full bg-surface shadow-elevation-1 ring-1 ring-border/70"
          />
          {BACKGROUND_THEMES.map((item) => {
            const selected = item.id === background;
            const Icon = item.isDark ? Moon : Sun;
            return (
              <button
                key={item.id}
                data-tab-id={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${item.name}背景`}
                onClick={() => {
                  if (item.id !== background) moveIndicator(item.id);
                  handleSelectBackground(item.id);
                }}
                className={`relative z-10 flex h-6 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                  selected ? "text-ink" : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                <Icon size={12} strokeWidth={selected ? 2 : 1.7} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Color & icon theme */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="shrink-0 text-[11px] font-medium text-ink-muted">颜色图标</span>
        <div role="radiogroup" aria-label="选择颜色图标主题" className="flex items-center gap-1.5">
          {ACCENT_THEMES.map((item) => {
            const selected = item.id === accent;
            const swatch = isDark ? item.darkAccent : item.lightAccent;
            const onAccent = isDark ? item.darkOnAccent : item.lightOnAccent;
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${item.name}颜色图标主题`}
                    onClick={() => handleSelectAccent(item.id)}
                    className="group grid h-6 w-6 cursor-pointer place-items-center rounded-full transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    <span
                      className={`grid h-4.5 w-4.5 place-items-center rounded-full transition-shadow ${
                        selected
                          ? "ring-[1.5px] ring-ink/50 ring-offset-[1.5px] ring-offset-sidebar"
                          : "ring-1 ring-line-strong/70 group-hover:ring-ink-muted"
                      }`}
                      style={{ backgroundColor: swatch, color: onAccent }}
                    >
                      {selected && <Check size={10} strokeWidth={3} />}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {item.name}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </div>
  );
}
