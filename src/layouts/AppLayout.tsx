import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../components/ui/tooltip";
import { EMPHASIZED_EASE, SNAPPY_SPRING } from "../lib/motion";
import { findRouteByPathname, NAV_GROUPS, routeAvailabilityLabel } from "../routes/navigation";
import { usePlatformStore, useStudioStore, useUiStore, useWorkspaceStore } from "../stores";
import { CONTENT_KIND_META } from "../types/content";
import { applyThemeToDocument, THEMES } from "../utils/themes";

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
  const activeTheme = THEMES.find((item) => item.id === theme) ?? THEMES[0];

  const navScrollRef = useRef<HTMLDivElement>(null);
  const prevSidebarOpenRef = useRef<boolean | null>(null);
  const [pillTop, setPillTop] = useState<number | null>(null);
  const [pillAnimate, setPillAnimate] = useState(false);

  useLayoutEffect(() => {
    if (loading) {
      prevSidebarOpenRef.current = null;
      return;
    }
    const container = navScrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-route-id="${activeRoute.id}"]`,
    );
    if (!activeEl) {
      setPillTop(null);
      prevSidebarOpenRef.current = sidebarOpen;
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const nextTop = activeRect.top - containerRect.top + container.scrollTop;
    const sameMode = prevSidebarOpenRef.current === sidebarOpen;
    setPillAnimate(sameMode && prevSidebarOpenRef.current !== null);
    setPillTop(nextTop);
    prevSidebarOpenRef.current = sidebarOpen;
  }, [activeRoute.id, sidebarOpen, loading]);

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
        <motion.div
          animate={{ scale: [0.96, 1.03, 0.96] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          className="grid h-12 w-12 place-items-center rounded-md border border-border bg-surface shadow-elevation-1"
        >
          <img className="h-7 w-7 object-contain" src="/icon.svg" alt="" />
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
                <img
                  className="h-6 w-6 shrink-0 object-contain"
                  src="/icon.svg"
                  alt="CreatorRelay"
                />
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
                {pillTop !== null && (
                  <span
                    aria-hidden="true"
                    className={`cr-nav-pill pointer-events-none absolute top-0 rounded-full border border-accent-border bg-secondary-container ${
                      sidebarOpen
                        ? "left-3 right-3 h-9.5"
                        : "left-1/2 -ml-6 h-8.5 w-12"
                    } ${pillAnimate ? "cr-nav-pill-animate" : ""}`}
                    style={{ transform: `translate3d(0, ${pillTop}px, 0)` }}
                  />
                )}
                {sidebarOpen ? (
                  <div className="relative space-y-4">
                    {NAV_GROUPS.map((group) => (
                      <section key={group.id}>
                        <div className="mb-1 px-3.5 text-[11px] font-semibold tracking-[0.04em] text-ink-muted/90">
                          {group.label}
                        </div>
                        <nav className="flex flex-col gap-0.5" aria-label={group.label}>
                          {group.routes.map((item) => {
                            const Icon = item.icon;
                            return (
                              <NavLink
                                key={item.id}
                                data-route-id={item.id}
                                to={item.path}
                                end={item.exact}
                                className={({ isActive }) =>
                                  `group relative flex h-9.5 items-center gap-3 rounded-full px-3.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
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
                          return (
                            <Tooltip key={item.id}>
                              <TooltipTrigger asChild>
                                <NavLink
                                  data-route-id={item.id}
                                  to={item.path}
                                  end={item.exact}
                                  aria-label={item.label}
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
                              <TooltipContent side="right">{item.label}</TooltipContent>
                            </Tooltip>
                          );
                        })}
                      </div>
                    ))}
                  </nav>
                )}
              </div>

              {/* Theme Quick-Switch Footer */}
              <div className="shrink-0 px-3 pt-1 pb-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={cycleTheme}
                      aria-label={`切换外观主题，当前为${activeTheme.name}`}
                      className={`flex h-9.5 w-full cursor-pointer items-center gap-2.5 rounded-full border border-transparent text-ink-secondary transition-all hover:border-border/80 hover:bg-surface/75 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                        sidebarOpen ? "px-3.5" : "justify-center"
                      }`}
                    >
                      <Palette size={16} className="shrink-0 text-accent" />
                      {sidebarOpen && (
                        <>
                          <span className="truncate text-xs font-medium">{activeTheme.name}</span>
                          <span className="ml-auto flex items-center gap-1" aria-hidden="true">
                            <span
                              className="h-3 w-3 rounded-full ring-1 ring-line-strong"
                              style={{ backgroundColor: activeTheme.swatches[1] }}
                            />
                            <span
                              className="h-3 w-3 rounded-full ring-1 ring-line-strong"
                              style={{ backgroundColor: activeTheme.swatches[2] }}
                            />
                          </span>
                        </>
                      )}
                    </button>
                  </TooltipTrigger>
                  {!sidebarOpen && (
                    <TooltipContent side="right">切换主题：{activeTheme.name}</TooltipContent>
                  )}
                </Tooltip>
              </div>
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
