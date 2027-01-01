import {
  type IconComponent,
  Workflow,
  BarChart3,
  BookOpen,
  Bot,
  Globe2,
  PanelsTopLeft,
  LayoutDashboard,
  Library,
  Link2,
  Plug,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "@/components/Icons";

export type RouteId =
  | "workbench"
  | "creation"
  | "dashboard"
  | "studio"
  | "publishing"
  | "content"
  | "analytics"
  | "assistant"
  | "platforms"
  | "adapters"
  | "browser"
  | "creator-centers"
  | "ecosystem"
  | "settings"
  | "settings-ai"
  | "settings-diagnostics";

export type NavGroup = "sop" | "assist" | "integration" | "governance" | "system";
export type RouteAvailability = "available" | "development" | "planned";

export interface RouteMeta {
  id: RouteId;
  path: string;
  label: string;
  priority: "P0" | "P0/P1" | "P1";
  group: NavGroup;
  icon: IconComponent;
  availability: RouteAvailability;
  milestone: string;
  exact?: boolean;
  badge?: string;
  step?: number;
  hint?: string;
}

export interface NavGroupMeta {
  id: NavGroup;
  label: string;
  routes: RouteMeta[];
}

export const PRD_ROUTES: RouteMeta[] = [
  {
    id: "workbench",
    path: "/workbench",
    label: "AI 工作台",
    priority: "P0",
    group: "sop",
    icon: Sparkles,
    availability: "available",
    milestone: "M7",
    hint: "从指令到复盘，跟踪五步创作发布流程",
  },
  {
    id: "creation",
    path: "/creation",
    label: "创作流程",
    priority: "P0",
    group: "sop",
    icon: Workflow,
    availability: "available",
    milestone: "M1",
    hint: "平台账号、内容创作、发布与分析",
  },
  // 核心创作发布 SOP（按执行顺序 1 -> 5）
  {
    id: "platforms",
    path: "/creation/platforms",
    label: "平台账号",
    priority: "P0",
    group: "sop",
    icon: Globe2,
    availability: "available",
    milestone: "M3",
    step: 1,
    hint: "绑定目标平台账号并校验会话状态",
  },
  {
    id: "studio",
    path: "/creation/studio",
    label: "内容工作室",
    priority: "P0",
    group: "sop",
    icon: BookOpen,
    availability: "available",
    milestone: "M2 / M5",
    step: 2,
    hint: "撰写内容主稿、派生多平台适配稿并创建发布任务",
  },
  {
    id: "publishing",
    path: "/creation/publishing",
    label: "发布中心",
    priority: "P0/P1",
    group: "sop",
    icon: Send,
    availability: "available",
    milestone: "M6",
    step: 3,
    hint: "执行自动与人工发布队列、定时调度及结果回传",
  },
  {
    id: "content",
    path: "/creation/content",
    label: "内容中心",
    priority: "P0",
    group: "sop",
    icon: Library,
    availability: "available",
    milestone: "M6",
    step: 4,
    hint: "同步并检索已发布的跨平台作品与快照",
  },
  {
    id: "analytics",
    path: "/creation/analytics",
    label: "数据分析",
    priority: "P0",
    group: "sop",
    icon: BarChart3,
    availability: "available",
    milestone: "M6",
    step: 5,
    hint: "对比跨平台流量趋势与原始指标进行复盘",
  },
  // 日常辅助
  {
    id: "dashboard",
    path: "/dashboard",
    label: "运营总览",
    priority: "P0",
    group: "assist",
    icon: LayoutDashboard,
    availability: "available",
    milestone: "M6",
    hint: "查看跨平台发布状态、风险队列与近期作品表现",
  },
  {
    id: "assistant",
    path: "/assistant",
    label: "AI 助手",
    priority: "P1",
    group: "assist",
    icon: Bot,
    availability: "available",
    milestone: "M7",
    hint: "对话式改写、工具调用与浏览器协助",
  },
  // 平台接入
  {
    id: "browser",
    path: "/browser",
    label: "内置浏览器",
    priority: "P1",
    group: "integration",
    icon: PanelsTopLeft,
    availability: "available",
    milestone: "M8",
    hint: "打开 Moltskin 标签页，继续登录和操作平台后台",
  },
  {
    id: "creator-centers",
    path: "/creator-centers",
    label: "创作者中心",
    priority: "P1",
    group: "integration",
    icon: Link2,
    availability: "available",
    milestone: "M7",
    hint: "在内置 Moltskin 浏览器中登录、查看和操作各平台后台",
  },
  {
    id: "adapters",
    path: "/adapters",
    label: "适配器与插件",
    priority: "P0",
    group: "integration",
    icon: Plug,
    availability: "available",
    milestone: "M4",
    hint: "管理适配器安装、权限审查、能力探测与载荷校验",
  },
  // 治理与诊断
  {
    id: "ecosystem",
    path: "/ecosystem",
    label: "生态治理",
    priority: "P1",
    group: "governance",
    icon: ShieldCheck,
    availability: "available",
    milestone: "M8",
    hint: "审查平台准入矩阵、账号级能力降级与合约兼容性",
  },
  {
    id: "settings-diagnostics",
    path: "/settings/diagnostics",
    label: "运行时诊断",
    priority: "P1",
    group: "governance",
    icon: Terminal,
    availability: "available",
    milestone: "M1",
    hint: "查看本地核心状态、数据库完整性、日志路径与探针",
  },
  // 系统设置
  {
    id: "settings",
    path: "/settings",
    label: "常规与外观",
    priority: "P0",
    group: "system",
    icon: Settings2,
    availability: "available",
    milestone: "M1",
    exact: true,
    hint: "设置背景主题、颜色图标主题及本地工作区存储",
  },
  {
    id: "settings-ai",
    path: "/settings/ai",
    label: "AI 模型配置",
    priority: "P0",
    group: "system",
    icon: Sparkles,
    availability: "available",
    milestone: "M5",
    hint: "管理 OpenAI 兼容模型供应商、密钥钥匙串及默认模型",
  },
];

export const PRIMARY_ROUTES = PRD_ROUTES.filter((route) => route.group === "sop" && !route.step);
export const SOP_ROUTES = PRD_ROUTES.filter((route) => route.step !== undefined);
export const ASSIST_ROUTES = PRD_ROUTES.filter((route) => route.group === "assist");
export const INTEGRATION_ROUTES = PRD_ROUTES.filter((route) => route.group === "integration");
export const GOVERNANCE_ROUTES = PRD_ROUTES.filter((route) => route.group === "governance");
export const SYSTEM_ROUTES = PRD_ROUTES.filter((route) => route.group === "system");

export const NAV_GROUPS: NavGroupMeta[] = [
  { id: "sop", label: "创作模块", routes: PRIMARY_ROUTES },
  { id: "assist", label: "日常辅助", routes: ASSIST_ROUTES },
  { id: "integration", label: "平台接入", routes: INTEGRATION_ROUTES },
  { id: "governance", label: "治理与诊断", routes: GOVERNANCE_ROUTES },
  { id: "system", label: "系统设置", routes: SYSTEM_ROUTES },
];

export const SECONDARY_ROUTES = [
  ...ASSIST_ROUTES,
  ...INTEGRATION_ROUTES,
  ...GOVERNANCE_ROUTES,
  ...SYSTEM_ROUTES,
];
export const PLANNED_ROUTES = PRD_ROUTES.filter((route) => route.availability === "planned");

const ROUTES_BY_SPECIFICITY = [...PRD_ROUTES].sort((a, b) => b.path.length - a.path.length);
const DEFAULT_FALLBACK_ROUTE = PRD_ROUTES.find((route) => route.id === "studio") ?? PRD_ROUTES[0];

export function routeAvailabilityLabel(route: RouteMeta) {
  if (route.availability === "available") return "可用";
  if (route.availability === "development") return "开发中";
  return "规划中";
}

export function findRouteByPathname(pathname: string): RouteMeta {
  const legacy = SOP_ROUTES.find(
    (route) => pathname === "/" + route.id || pathname.startsWith("/" + route.id + "/"),
  );
  if (legacy) return legacy;
  return (
    ROUTES_BY_SPECIFICITY.find(
      (route) => pathname === route.path || pathname.startsWith(`${route.path}/`),
    ) ?? DEFAULT_FALLBACK_ROUTE
  );
}
