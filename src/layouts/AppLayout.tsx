import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ChevronsUpDown,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  X,
} from "../components/Icons";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router";
import { Button } from "../components/Button";
import { TextInput } from "../components/TextInput";
import {
  findRouteByPathname,
  NAV_GROUPS,
  routeAvailabilityLabel,
} from "../routes/navigation";
import { usePlatformStore, useStudioStore, useUiStore, useWorkspaceStore } from "../stores";
import { CONTENT_KIND_META } from "../types/content";
import { applyThemeToDocument } from "../utils/themes";

const ROUTE_VIEW_VARIANTS = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.14, ease: "easeOut" as const },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.08, ease: "easeIn" as const },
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
      left: rect.right + 8,
    });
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
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-canvas text-ink-secondary">
        <img className="h-7 w-7 object-contain opacity-80" src="/icon.svg" alt="" />
        <span className="text-xs text-ink-muted">正在加载工作区...</span>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-canvas text-ink">
      {/* Top Workbench Bar */}
      <header className="z-20 flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-sidebar px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            aria-label={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex shrink-0 cursor-pointer items-center gap-2 text-left"
          >
            <img className="h-5 w-5 shrink-0 object-contain" src="/icon.svg" alt="CreatorRelay" />
            <span className="whitespace-nowrap text-sm font-medium text-ink">CreatorRelay</span>
          </button>

          <span className="text-ink-faint select-none" aria-hidden="true">
            /
          </span>

          <span className="hidden truncate text-xs font-medium text-ink-secondary sm:inline">
            {activeRoute.label}
          </span>

          <span
            className="mx-1 hidden h-3 w-px shrink-0 bg-line-strong sm:inline-block"
            aria-hidden="true"
          />

          {/* Workspace Path Switcher */}
          <button
            type="button"
            onClick={() => void chooseWorkspace()}
            title={
              workspace?.path
                ? `当前工作空间：${workspace.path}（点击切换文件夹）`
                : "选择本地工作空间文件夹"
            }
            aria-label={`切换工作空间文件夹：${workspace?.name ?? "未选择"}`}
            className="group flex h-7 min-w-0 max-w-[380px] cursor-pointer items-center gap-2 rounded-sm border border-line bg-surface px-2 text-left transition-colors hover:border-line-strong hover:bg-surface-soft focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            <FolderOpen size={13} className="shrink-0 text-ink-muted group-hover:text-accent" />
            <span className="truncate text-xs font-medium text-ink">
              {workspace?.name ?? "选择工作区"}
            </span>
            {workspace?.path && (
              <span className="hidden max-w-[180px] truncate text-xs text-ink-muted lg:inline">
                {workspace.path}
              </span>
            )}
            <ChevronsUpDown
              size={12}
              className="shrink-0 text-ink-muted transition-colors group-hover:text-ink"
            />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            title="新建内容 (⌘N)"
            onClick={() => setIsCreating(true)}
          >
            <Plus size={14} />
            <span>新建内容</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className="relative z-10 flex h-full shrink-0 flex-col overflow-hidden border-r border-line bg-sidebar transition-[width] duration-150 ease-out"
          style={{ width: sidebarOpen ? 216 : 52 }}
          aria-label="应用侧边栏"
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
            {sidebarOpen ? (
              <div className="space-y-4">
                {NAV_GROUPS.map((group, groupIndex) => (
                  <section
                    key={group.id}
                    className={groupIndex > 0 ? "border-t border-line pt-3" : undefined}
                  >
                    <div className="mb-1 px-2 text-xs font-medium text-ink-muted">
                      {group.label}
                    </div>
                    <nav className="flex flex-col gap-1" aria-label={group.label}>
                      {group.routes.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.id}
                            to={item.path}
                            end={item.exact}
                            className={({ isActive }) =>
                              `group relative flex h-7 items-center gap-2 rounded-sm px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
                                isActive
                                  ? "bg-hover font-medium text-ink"
                                  : "text-ink-secondary hover:bg-hover/60 hover:text-ink"
                              }`
                            }
                          >
                            {({ isActive }) => (
                              <>
                                {isActive && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute top-1 bottom-1 left-0 w-0.5 bg-accent"
                                  />
                                )}
                                <Icon
                                  size={14}
                                  className={`shrink-0 transition-colors ${
                                    isActive
                                      ? "text-accent"
                                      : "text-ink-muted group-hover:text-ink-secondary"
                                  }`}
                                />
                                <span className="truncate">{item.label}</span>
                                {item.availability !== "available" && (
                                  <span
                                    className={`ml-auto text-xs ${
                                      item.availability === "development"
                                        ? "text-warn"
                                        : "text-ink-muted"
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
                      groupIndex > 0 ? "mt-2 border-t border-line pt-2" : ""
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
                            `relative grid h-8 w-8 place-items-center rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
                              isActive
                                ? "bg-hover text-accent"
                                : "text-ink-secondary hover:bg-hover/60 hover:text-ink"
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              {isActive && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-1 bottom-1 left-0 w-0.5 bg-accent"
                                />
                              )}
                              <Icon size={15} />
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

          {/* Settings Icon Footer */}
          <div className="flex shrink-0 items-center border-t border-line p-2">
            <button
              type="button"
              onClick={() => navigate("/settings")}
              title="常规与外观设置"
              aria-label="常规与外观设置"
              className={`grid h-8 w-8 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink ${
                sidebarOpen ? "" : "mx-auto"
              }`}
            >
              <Settings2 size={15} />
            </button>
          </div>
        </aside>

        {/* Main Content Stage */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
          {bannerMessage && (
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-soft px-6 py-2 text-xs text-ink-secondary">
              <span className={isDevRoute ? "text-warn" : "text-ink-secondary"}>
                {bannerMessage}
              </span>
              {showDemoBanner && (
                <button
                  type="button"
                  onClick={() => setShowDemoBanner(false)}
                  aria-label="关闭提示"
                  className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted hover:bg-hover hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-soft px-6 py-2 text-xs text-err">
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                aria-label="关闭错误"
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-err hover:bg-hover"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <AnimatePresence>
            {notice && (
              <motion.div
                key="toast"
                role="status"
                initial={reducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-sm bg-toast-bg px-3 py-2 text-xs font-medium text-toast-ink shadow-overlay"
              >
                {notice}
              </motion.div>
            )}
          </AnimatePresence>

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

      {/* Collapsed Sidebar Route Tooltip */}
      {!sidebarOpen && hoveredRoute && (
        <div
          id="collapsed-nav-tooltip"
          role="tooltip"
          style={{ top: hoveredRoute.top, left: hoveredRoute.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2"
        >
          <div className="rounded-sm bg-toast-bg px-3 py-1 text-xs font-medium whitespace-nowrap text-toast-ink shadow-overlay">
            {hoveredRoute.label}
          </div>
        </div>
      )}

      {/* Create Document Modal */}
      {isCreating && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsCreating(false);
          }}
        >
          <form
            className="relative w-[min(460px,calc(100vw-32px))] border border-line-strong bg-surface p-6 shadow-overlay"
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreateSubmit();
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-md font-medium text-ink">新建内容主稿</h2>
              <button
                type="button"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                onClick={() => setIsCreating(false)}
                aria-label="关闭"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <span className="mb-2 block text-xs font-medium text-ink-secondary">内容形态</span>
                <div className="grid grid-cols-2 gap-2">
                  {CONTENT_KIND_META.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => setNewKind(item.kind)}
                      className={`cursor-pointer rounded-sm border p-3 text-left transition-colors ${
                        newKind === item.kind
                          ? "border-accent bg-accent-soft text-ink"
                          : "border-line bg-surface hover:border-line-strong"
                      }`}
                    >
                      <div className="text-sm font-medium text-ink">{item.label}</div>
                      <div className="mt-1 text-xs text-ink-muted">{item.description}</div>
                    </button>
                  ))}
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
                <span className="text-xs text-ink-muted">示例标题</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_STARTER_TITLES.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="ghost"
                      size="sm"
                      className="border border-line"
                      onClick={() => setNewTitle(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setIsCreating(false)}>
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
