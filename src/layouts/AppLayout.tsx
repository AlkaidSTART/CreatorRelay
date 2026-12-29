import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ChevronsUpDown,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  X,
} from "../components/Icons";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router";
import { BrandLogo } from "../components/BrandLogo";
import { Button } from "../components/Button";
import { getOffsetWithin } from "../components/MotionPrimitives";
import { TextInput } from "../components/TextInput";
import { ThemeSwitcher } from "../components/ThemeSwitcher";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../components/ui/tooltip";
import { EMPHASIZED_EASE, SNAPPY_SPRING } from "../lib/motion";
import { findRouteByPathname, NAV_GROUPS, routeAvailabilityLabel } from "../routes/navigation";
import { usePlatformStore, useStudioStore, useUiStore, useWorkspaceStore } from "../stores";
import { CONTENT_KIND_META } from "../types/content";
import { applyThemeToDocument } from "../utils/themes";

const QUICK_STARTER_TITLES = [
  "一次生产环境的性能调优复盘",
  "本地优先工具链的 3 个设计取舍",
  "从零搭建个人多平台内容工作流",
];

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentOutlet = useOutlet();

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

  const navScrollRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const lastPillTargetRef = useRef<{ routeId: string; sidebarOpen: boolean; top: number } | null>(
    null,
  );

  const syncPillPosition = useCallback(
    (routeId: string, animate: boolean) => {
      const container = navScrollRef.current;
      const pill = pillRef.current;
      if (!container || !pill) return;
      const activeEl = container.querySelector<HTMLElement>(`[data-route-id="${routeId}"]`);
      const offset = activeEl ? getOffsetWithin(activeEl, container) : null;
      if (!offset) {
        pill.style.opacity = "0";
        lastPillTargetRef.current = null;
        return;
      }
      const prev = lastPillTargetRef.current;
      if (prev && prev.routeId === routeId && prev.sidebarOpen === sidebarOpen && prev.top === offset.top) {
        return;
      }
      pill.classList.toggle("cr-nav-pill-animate", animate);
      pill.style.transform = `translate3d(0, ${offset.top}px, 0)`;
      pill.style.opacity = "1";
      lastPillTargetRef.current = { routeId, sidebarOpen, top: offset.top };
    },
    [sidebarOpen],
  );

  useLayoutEffect(() => {
    if (loading) {
      lastPillTargetRef.current = null;
      return;
    }
    const prev = lastPillTargetRef.current;
    if (prev && prev.routeId === activeRoute.id && prev.sidebarOpen === sidebarOpen) {
      return;
    }
    const animate = prev !== null && prev.sidebarOpen === sidebarOpen;
    syncPillPosition(activeRoute.id, animate);
  }, [activeRoute.id, sidebarOpen, loading, syncPillPosition]);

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
        <motion.div
          animate={{ scale: [0.96, 1.03, 0.96] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          <BrandLogo size={44} />
        </motion.div>
        <span className="text-xs font-medium text-ink-muted">正在加载工作区...</span>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={180} skipDelayDuration={250}>
        <div className="flex h-full w-full flex-col overflow-hidden bg-sidebar text-ink">
          {/* Seamless Top App Bar */}
          <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 bg-sidebar px-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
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
                className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full px-1.5 py-1 text-left transition-colors hover:bg-hover/70"
              >
                <BrandLogo size={24} className="shrink-0" />
                <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-ink">
                  CreatorRelay
                </span>
              </button>

              {/* Pill Workspace Switcher */}
              <button
                type="button"
                onClick={() => void chooseWorkspace()}
                title={
                  workspace?.path
                    ? `当前工作空间：${workspace.path}（点击切换文件夹）`
                    : "选择本地工作空间文件夹"
                }
                aria-label={`切换工作空间文件夹：${workspace?.name ?? "未选择"}`}
                className="group ml-1 flex h-8.5 min-w-0 max-w-[360px] cursor-pointer items-center gap-2 rounded-full border border-border/80 bg-surface/80 px-3 text-left transition-all hover:border-input hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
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
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.965 }}
                transition={{ duration: 0.14 }}
                title="新建内容 (⌘N)"
                onClick={() => setIsCreating(true)}
                className="cr-btn-primary inline-flex h-9.5 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-4.5 text-sm font-medium whitespace-nowrap shadow-fab transition-[filter,box-shadow] duration-150 hover:brightness-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
              >
                <Plus size={16} strokeWidth={2.2} />
                <span>新建内容</span>
              </motion.button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Navigation Drawer / Navigation Rail */}
            <aside
              className="relative z-10 flex h-full shrink-0 flex-col overflow-hidden bg-sidebar transition-[width] duration-200 ease-out"
              style={{ width: sidebarOpen ? 236 : 72 }}
              aria-label="应用侧边栏"
            >
              <div
                ref={navScrollRef}
                className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-3"
              >
                <span
                  ref={pillRef}
                  aria-hidden="true"
                  className={`cr-nav-pill pointer-events-none absolute top-0 rounded-full border border-accent-border bg-secondary-container ${
                    sidebarOpen ? "left-3 right-3 h-9" : "left-1/2 -ml-6 h-8.5 w-12"
                  }`}
                  style={{ opacity: 0 }}
                />
                {sidebarOpen ? (
                  <div className="relative space-y-3.5">
                    {NAV_GROUPS.map((group, groupIndex) => (
                      <section
                        key={group.id}
                        className={groupIndex === 1 ? "border-t border-border/70 pt-3.5" : undefined}
                      >
                        <div className="mb-1 flex items-center justify-between px-3.5 text-[11px] font-semibold tracking-[0.04em] text-ink-muted/90">
                          <span>{group.label}</span>
                          {group.badge && (
                            <span className="rounded-full bg-surface-high/90 px-1.5 py-px text-[10px] font-semibold tracking-[0.04em] text-accent">
                              {group.badge}
                            </span>
                          )}
                        </div>
                        <nav className="flex flex-col gap-0.5" aria-label={group.label}>
                          {group.routes.map((item) => {
                            const Icon = item.icon;
                            const stepTitle = item.step
                              ? `第 ${item.step} 步 · ${item.hint ?? item.label}`
                              : item.hint;
                            return (
                              <NavLink
                                key={item.id}
                                data-route-id={item.id}
                                to={item.path}
                                end={item.exact}
                                title={stepTitle}
                                onClick={(event) => {
                                  if (
                                    event.button === 0 &&
                                    !event.metaKey &&
                                    !event.ctrlKey &&
                                    !event.shiftKey &&
                                    !event.altKey
                                  ) {
                                    syncPillPosition(item.id, true);
                                  }
                                }}
                                className={({ isActive }) =>
                                  `group relative flex h-9 items-center gap-3 rounded-full px-3.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                                    isActive
                                      ? "font-semibold text-on-secondary-container"
                                      : "font-medium text-ink-secondary hover:bg-hover/70 hover:text-ink"
                                  }`
                                }
                              >
                                {({ isActive }) => (
                                  <>
                                    <Icon
                                      size={16}
                                      strokeWidth={isActive ? 2.1 : 1.65}
                                      className={`relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-[1.06] ${
                                        isActive
                                          ? "text-accent"
                                          : "text-ink-muted group-hover:text-ink"
                                      }`}
                                    />
                                    <span className="relative z-10 truncate">{item.label}</span>
                                    {item.step !== undefined && item.availability === "available" && (
                                      <span
                                        aria-label={`步骤 ${item.step}`}
                                        className={`relative z-10 ml-auto grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-full px-1 text-[10.5px] font-semibold tabular-nums transition-colors ${
                                          isActive
                                            ? "bg-accent/15 text-accent"
                                            : "bg-surface-high/80 text-ink-muted group-hover:text-ink-secondary"
                                        }`}
                                      >
                                        {item.step}
                                      </span>
                                    )}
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
                  <nav className="relative flex flex-col items-center gap-1" aria-label="快捷导航">
                    {NAV_GROUPS.map((group, groupIndex) => (
                      <div
                        key={group.id}
                        className={`flex w-full flex-col items-center gap-1 ${
                          groupIndex > 0 ? "mt-2 border-t border-border pt-2" : ""
                        }`}
                      >
                        {group.routes.map((item) => {
                          const Icon = item.icon;
                          const tooltipText = item.step ? `${item.step}. ${item.label}` : item.label;
                          return (
                            <Tooltip key={item.id}>
                              <TooltipTrigger asChild>
                                <NavLink
                                  data-route-id={item.id}
                                  to={item.path}
                                  end={item.exact}
                                  aria-label={tooltipText}
                                  onClick={(event) => {
                                    if (
                                      event.button === 0 &&
                                      !event.metaKey &&
                                      !event.ctrlKey &&
                                      !event.shiftKey &&
                                      !event.altKey
                                    ) {
                                      syncPillPosition(item.id, true);
                                    }
                                  }}
                                  className={({ isActive }) =>
                                    `relative grid h-8.5 w-12 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                                      isActive
                                        ? "text-accent"
                                        : "text-ink-secondary hover:bg-hover/70 hover:text-ink"
                                    }`
                                  }
                                >
                                  {({ isActive }) => (
                                    <Icon
                                      size={18}
                                      strokeWidth={isActive ? 2.1 : 1.65}
                                      className="relative z-10"
                                    />
                                  )}
                                </NavLink>
                              </TooltipTrigger>
                              <TooltipContent side="right">{tooltipText}</TooltipContent>
                            </Tooltip>
                          );
                        })}
                      </div>
                    ))}
                  </nav>
                )}
              </div>

              {/* Background & Color Icon Theme Switcher */}
              <ThemeSwitcher expanded={sidebarOpen} />
            </aside>

            {/* Floating Rounded Content Stage with Ambient Glow */}
            <div className="cr-stage relative mr-3 mb-3 flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border shadow-elevation-1">
              <AnimatePresence initial={false}>
                {bannerMessage && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: EMPHASIZED_EASE }}
                    className="shrink-0 overflow-hidden"
                  >
                    <div className="mx-7 mt-3.5 flex items-center justify-between gap-3 rounded-md border border-border/60 bg-secondary-container/55 px-4 py-2 text-xs text-on-secondary-container">
                      <span className={isDevRoute ? "font-medium text-warn" : ""}>
                        {bannerMessage}
                      </span>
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
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="mx-7 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-md bg-err-container px-4 py-2.5 text-xs font-medium text-err"
                  >
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={clearError}
                      aria-label="关闭错误"
                      className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-err transition-colors hover:bg-black/5"
                    >
                      <X size={13} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
                <div key={location.pathname} className="cr-page-enter h-full w-full min-w-0">
                  {currentOutlet}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-Center Snackbar */}
          <AnimatePresence>
            {notice && (
              <motion.div
                key="toast"
                role="status"
                initial={{ opacity: 0, y: 18, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={SNAPPY_SPRING}
                className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-toast-bg px-4.5 py-2.5 text-[13px] font-medium text-toast-ink shadow-overlay"
              >
                {notice}
              </motion.div>
            )}
          </AnimatePresence>

          {/* shadcn / Radix Create Document Dialog */}
          <Dialog open={isCreating} onOpenChange={setIsCreating}>
            <DialogContent className="max-w-[490px]">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleCreateSubmit();
                }}
              >
                <DialogHeader>
                  <DialogTitle>新建内容主稿</DialogTitle>
                  <DialogDescription>
                    选择一种内容形态开始创作，后续可一键派生到多个平台
                  </DialogDescription>
                </DialogHeader>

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
                            className={`relative cursor-pointer rounded-md border p-3.5 text-left transition-all active:scale-[0.985] ${
                              active
                                ? "border-accent/50 bg-secondary-container text-on-secondary-container shadow-elevation-1"
                                : "border-border bg-surface-soft text-ink hover:border-input hover:bg-surface-high/60"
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
                          className="cursor-pointer rounded-full border border-border bg-surface-soft px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:bg-secondary-container hover:text-on-secondary-container"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <DialogFooter>
                  <Button variant="ghost" size="md" onClick={() => setIsCreating(false)}>
                    取消
                  </Button>
                  <Button type="submit" variant="primary" size="md" disabled={!newTitle.trim()}>
                    创建并开始编辑
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}
