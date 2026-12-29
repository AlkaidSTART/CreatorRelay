import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ChevronsUpDown,
  FolderOpen,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  X,
} from "../components/Icons";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router";
import { Button } from "../components/Button";
import { TextInput } from "../components/TextInput";
import { findRouteByPathname, NAV_GROUPS, routeAvailabilityLabel } from "../routes/navigation";
import { usePlatformStore, useStudioStore, useUiStore, useWorkspaceStore } from "../stores";
import { CONTENT_KIND_META } from "../types/content";
import { applyThemeToDocument, THEMES } from "../utils/themes";

const ROUTE_VIEW_VARIANTS = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: [0.2, 0, 0, 1] as const },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.1, ease: [0.3, 0, 1, 1] as const },
  },
};

const QUICK_STARTER_TITLES = [
  "一次生产环境的性能调优复盘",
  "本地优先工具链的 3 个设计取舍",
  "从零搭建个人多平台内容工作流",
];

interface CollapsedRouteTooltip {
  id: string;
  label: string;
  top: number;
  left: number;
}

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentOutlet = useOutlet();
  const reducedMotion = useReducedMotion();

  const workspace = useWorkspaceStore((state) => state.workspace);
  const loading = useWorkspaceStore((state) => state.loading);
  const initialize = useWorkspaceStore((state) => state.initialize);
  const initializePlatforms = usePlatformStore((state) => state.initialize);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const createPackage = useStudioStore((state) => state.createPackage);
  const saveCurrentDocument = useWorkspaceStore((state) => state.saveCurrentDocument);

  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const showToast = useUiStore((state) => state.showToast);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const showDemoBanner = useUiStore((state) => state.showDemoBanner);
  const setShowDemoBanner = useUiStore((state) => state.setShowDemoBanner);
  const isCreating = useUiStore((state) => state.isCreating);
  const setIsCreating = useUiStore((state) => state.setIsCreating);
  const newTitle = useUiStore((state) => state.newTitle);
  const setNewTitle = useUiStore((state) => state.setNewTitle);
  const newKind = useUiStore((state) => state.newKind);
  const setNewKind = useUiStore((state) => state.setNewKind);
  const error = useUiStore((state) => state.error);
  const clearError = useUiStore((state) => state.clearError);
  const notice = useUiStore((state) => state.notice);

  const activeRoute = findRouteByPathname(location.pathname);
  const isStudioRoute = location.pathname.startsWith("/studio");
  const [hoveredRoute, setHoveredRoute] = useState<CollapsedRouteTooltip | null>(null);
  const activeTheme = THEMES.find((item) => item.id === theme) ?? THEMES[0];

  useEffect(() => {
    if (sidebarOpen) {
      setHoveredRoute(null);
    }
  }, [sidebarOpen]);

  function showRouteTooltip(item: { id: string; label: string }, target: HTMLElement) {
    const rect = target.getBoundingClientRect();
    setHoveredRoute({
      id: item.id,
      label: item.label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  }

  function cycleTheme() {
    const index = THEMES.findIndex((item) => item.id === theme);
    const next = THEMES[(index + 1) % THEMES.length];
    setTheme(next.id);
    showToast(`已切换为「${next.name}」主题`);
  }

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    void initialize();
    void initializePlatforms();
  }, [initialize, initializePlatforms]);

  useEffect(() => {
    document.title = `CreatorRelay — ${activeRoute.label}`;
  }, [activeRoute.label]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        setIsCreating(true);
      } else if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveCurrentDocument();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [saveCurrentDocument, setIsCreating]);

  async function handleCreateSubmit() {
    const created = await createPackage(newKind, newTitle);
    if (created) {
      setNewTitle("");
      setIsCreating(false);
      if (!isStudioRoute) navigate("/studio");
    }
  }

  const isDevRoute = activeRoute.availability === "development";
  const bannerMessage =
    isDevRoute && showDemoBanner
      ? `开发中 (${activeRoute.milestone}) · 当前为浏览器演示环境，桌面端直接读写本地文件夹`
      : isDevRoute
        ? `开发中 (${activeRoute.milestone}) · 当前模块尚未完成阶段验收`
        : showDemoBanner
          ? "演示环境 · 所有操作均可交互体验，桌面端直接读写本地文件夹"
          : null;

  if (loading) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-sidebar text-ink-secondary">
        <div className="grid h-12 w-12 place-items-center rounded-[16px] bg-surface shadow-elevation-1">
          <img className="h-7 w-7 object-contain" src="/icon.svg" alt="" />
        </div>
        <span className="text-xs font-medium text-ink-muted">正在加载工作区...</span>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-sidebar text-ink">
      {/* M3 Seamless Top App Bar */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 bg-sidebar px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            aria-label={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full px-1.5 py-1 text-left transition-colors hover:bg-hover/60"
          >
            <img className="h-6 w-6 shrink-0 object-contain" src="/icon.svg" alt="CreatorRelay" />
            <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-ink">
              CreatorRelay
            </span>
          </button>

          {/* M3 Pill Workspace Switcher */}
          <button
            type="button"
            onClick={() => void chooseWorkspace()}
            title={
              workspace?.path
                ? `当前工作空间：${workspace.path}（点击切换文件夹）`
                : "选择本地工作空间文件夹"
            }
            aria-label={`切换工作空间文件夹：${workspace?.name ?? "未选择"}`}
            className="group ml-1 flex h-8.5 min-w-0 max-w-[360px] cursor-pointer items-center gap-2 rounded-full bg-surface-high/85 px-3 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <FolderOpen size={14} className="shrink-0 text-accent" />
            <span className="truncate text-[13px] font-medium text-ink">
              {workspace?.name ?? "选择工作区"}
            </span>
            <ChevronsUpDown
              size={13}
              className="shrink-0 text-ink-muted transition-colors group-hover:text-ink"
            />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* M3 Extended FAB-style Primary Action */}
          <button
            type="button"
            title="新建内容 (⌘N)"
            onClick={() => setIsCreating(true)}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md bg-accent px-4.5 text-sm font-medium whitespace-nowrap text-accent-on shadow-fab transition-[background-color,box-shadow,transform] duration-150 hover:bg-accent-hover hover:shadow-overlay active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
          >
            <Plus size={16} strokeWidth={2} />
            <span>新建内容</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* M3 Navigation Drawer / Navigation Rail */}
        <aside
          className="relative z-10 flex h-full shrink-0 flex-col overflow-hidden bg-sidebar transition-[width] duration-200 ease-out"
          style={{ width: sidebarOpen ? 236 : 72 }}
          aria-label="应用侧边栏"
        >
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-3">
            {sidebarOpen ? (
              <div className="space-y-4">
                {NAV_GROUPS.map((group) => (
                  <section key={group.id}>
                    <div className="mb-1 px-3.5 text-xs font-medium text-ink-muted">
                      {group.label}
                    </div>
                    <nav className="flex flex-col gap-0.5" aria-label={group.label}>
                      {group.routes.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.id}
                            to={item.path}
                            end={item.exact}
                            className={({ isActive }) =>
                              `group relative flex h-10 items-center gap-3 rounded-full px-3.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                                isActive
                                  ? "font-semibold text-on-secondary-container"
                                  : "font-medium text-ink-secondary hover:bg-hover/70 hover:text-ink"
                              }`
                            }
                          >
                            {({ isActive }) => (
                              <>
                                {isActive && (
                                  <motion.span
                                    layoutId={reducedMotion ? undefined : "m3-nav-pill-open"}
                                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 rounded-full bg-secondary-container"
                                  />
                                )}
                                <Icon
                                  size={17}
                                  strokeWidth={isActive ? 2 : 1.6}
                                  className={`relative z-10 shrink-0 transition-colors ${
                                    isActive
                                      ? "text-on-secondary-container"
                                      : "text-ink-muted group-hover:text-ink"
                                  }`}
                                />
                                <span className="relative z-10 truncate">{item.label}</span>
                                {item.availability !== "available" && (
                                  <span
                                    className={`relative z-10 ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                      item.availability === "development"
                                        ? "bg-warn-container text-warn"
                                        : "bg-surface-high text-ink-muted"
                                    }`}
                                  >
                                    {routeAvailabilityLabel(item)}
                                  </span>
                                )}
                              </>
                            )}
                          </NavLink>
                        );
                      })}
                    </nav>
                  </section>
                ))}
              </div>
            ) : (
              <nav
                className="flex flex-col items-center gap-1"
                aria-label="快捷导航"
                onMouseLeave={() => setHoveredRoute(null)}
                onScroll={() => setHoveredRoute(null)}
              >
                {NAV_GROUPS.map((group, groupIndex) => (
                  <div
                    key={group.id}
                    className={`flex w-full flex-col items-center gap-1 ${
                      groupIndex > 0 ? "mt-2 border-t border-line/70 pt-2" : ""
                    }`}
                  >
                    {group.routes.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.id}
                          to={item.path}
                          end={item.exact}
                          aria-label={item.label}
                          aria-describedby={
                            hoveredRoute?.id === item.id ? "collapsed-nav-tooltip" : undefined
                          }
                          onMouseEnter={(event) => showRouteTooltip(item, event.currentTarget)}
                          onFocus={(event) => showRouteTooltip(item, event.currentTarget)}
                          onBlur={() => setHoveredRoute(null)}
                          onClick={() => setHoveredRoute(null)}
                          className={({ isActive }) =>
                            `relative grid h-8.5 w-12 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              isActive
                                ? "text-on-secondary-container"
                                : "text-ink-secondary hover:bg-hover/70 hover:text-ink"
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              {isActive && (
                                <motion.span
                                  layoutId={reducedMotion ? undefined : "m3-nav-pill-rail"}
                                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 rounded-full bg-secondary-container"
                                />
                              )}
                              <Icon
                                size={18}
                                strokeWidth={isActive ? 2 : 1.6}
                                className="relative z-10"
                              />
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                ))}
              </nav>
            )}
          </div>

          {/* M3 Theme Quick-Switch Footer */}
          <div className="shrink-0 px-3 pt-1 pb-3">
            <button
              type="button"
              onClick={cycleTheme}
              title={`切换外观主题（当前：${activeTheme.name}）`}
              aria-label={`切换外观主题，当前为${activeTheme.name}`}
              className={`flex h-9.5 w-full cursor-pointer items-center gap-2.5 rounded-full text-ink-secondary transition-colors hover:bg-hover/80 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                sidebarOpen ? "px-3.5" : "justify-center"
              }`}
            >
              <Palette size={16} className="shrink-0 text-accent" />
              {sidebarOpen && (
                <>
                  <span className="truncate text-xs font-medium">{activeTheme.name}</span>
                  <span className="ml-auto flex items-center gap-1" aria-hidden="true">
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: activeTheme.swatches[1] }}
                    />
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: activeTheme.swatches[2] }}
                    />
                  </span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* M3 Rounded Floating Content Stage */}
        <div className="relative mr-3 mb-3 flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line/45 bg-canvas shadow-elevation-1">
          {bannerMessage && (
            <div className="mx-7 mt-4 flex shrink-0 items-center justify-between gap-3 rounded-md bg-secondary-container/60 px-4 py-2 text-xs text-on-secondary-container">
              <span className={isDevRoute ? "font-medium text-warn" : ""}>{bannerMessage}</span>
              {showDemoBanner && (
                <button
                  type="button"
                  onClick={() => setShowDemoBanner(false)}
                  aria-label="关闭提示"
                  className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="mx-7 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-md bg-err-container px-4 py-2.5 text-xs font-medium text-err">
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                aria-label="关闭错误"
                className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-err transition-colors hover:bg-black/5"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                variants={reducedMotion ? undefined : ROUTE_VIEW_VARIANTS}
                initial={reducedMotion ? false : "initial"}
                animate="animate"
                exit={reducedMotion ? undefined : "exit"}
                className="h-full w-full min-w-0"
              >
                {currentOutlet}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* M3 Bottom-Center Snackbar */}
      <AnimatePresence>
        {notice && (
          <motion.div
            key="toast"
            role="status"
            initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-sm bg-toast-bg px-4.5 py-2.5 text-[13px] font-medium text-toast-ink shadow-overlay"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsed Sidebar Route Tooltip */}
      {!sidebarOpen && hoveredRoute && (
        <div
          id="collapsed-nav-tooltip"
          role="tooltip"
          style={{ top: hoveredRoute.top, left: hoveredRoute.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2"
        >
          <div className="rounded-sm bg-toast-bg px-3 py-1.5 text-xs font-medium whitespace-nowrap text-toast-ink shadow-overlay">
            {hoveredRoute.label}
          </div>
        </div>
      )}

      {/* M3 Create Document Dialog */}
      {isCreating && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/32 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsCreating(false);
          }}
        >
          <form
            className="m3-dialog relative w-[min(480px,calc(100vw-32px))] p-6"
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreateSubmit();
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
                新建内容主稿
              </h2>
              <button
                type="button"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                onClick={() => setIsCreating(false)}
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <span className="mb-2.5 block text-xs font-medium text-ink-secondary">
                  内容形态
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {CONTENT_KIND_META.map((item) => {
                    const active = newKind === item.kind;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => setNewKind(item.kind)}
                        className={`cursor-pointer rounded-md p-3.5 text-left transition-all ${
                          active
                            ? "bg-secondary-container text-on-secondary-container ring-1 ring-accent/40"
                            : "bg-surface-soft text-ink hover:bg-surface-high"
                        }`}
                      >
                        <div className="text-sm font-semibold">{item.label}</div>
                        <div
                          className={`mt-0.5 text-xs ${
                            active ? "text-on-secondary-container/80" : "text-ink-muted"
                          }`}
                        >
                          {item.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="document-title"
                  className="mb-2 block text-xs font-medium text-ink-secondary"
                >
                  内容标题
                </label>
                <TextInput
                  id="document-title"
                  size="md"
                  autoFocus
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="例如：一次关于边缘计算的轻量化实践"
                  className="w-full"
                />
              </div>

              <div>
                <span className="text-xs font-medium text-ink-muted">快速灵感</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_STARTER_TITLES.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setNewTitle(suggestion)}
                      className="cursor-pointer rounded-full bg-surface-soft px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" size="md" onClick={() => setIsCreating(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!newTitle.trim()}>
                创建并开始编辑
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
