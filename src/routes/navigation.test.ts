import { describe, expect, it } from "vitest";
import {
  ASSIST_ROUTES,
  findRouteByPathname,
  GOVERNANCE_ROUTES,
  INTEGRATION_ROUTES,
  NAV_GROUPS,
  PRD_ROUTES,
  SOP_ROUTES,
  SYSTEM_ROUTES,
} from "./navigation";

describe("PRD route navigation definitions", () => {
  it("defines all 16 routes across 5 sidebar groups with unique paths", () => {
    const ids = PRD_ROUTES.map((route) => route.id);
    const paths = PRD_ROUTES.map((route) => route.path);

    expect(ids).toEqual([
      "workbench",
      "creation",
      "platforms",
      "studio",
      "publishing",
      "content",
      "analytics",
      "dashboard",
      "assistant",
      "browser",
      "creator-centers",
      "adapters",
      "ecosystem",
      "settings-diagnostics",
      "settings",
      "settings-ai",
    ]);
    expect(new Set(paths).size).toBe(16);
    expect(NAV_GROUPS.map((group) => group.id)).toEqual([
      "sop",
      "assist",
      "integration",
      "governance",
      "system",
    ]);
    expect(
      NAV_GROUPS[0].routes.length +
        SOP_ROUTES.length +
        ASSIST_ROUTES.length +
        INTEGRATION_ROUTES.length +
        GOVERNANCE_ROUTES.length +
        SYSTEM_ROUTES.length,
    ).toBe(PRD_ROUTES.length);
  });

  it("orders the core publishing SOP sequentially from step 1 to 5", () => {
    expect(SOP_ROUTES.map((route) => ({ id: route.id, step: route.step }))).toEqual([
      { id: "platforms", step: 1 },
      { id: "studio", step: 2 },
      { id: "publishing", step: 3 },
      { id: "content", step: 4 },
      { id: "analytics", step: 5 },
    ]);
    expect(NAV_GROUPS[0].label).toBe("创作模块");
    expect(NAV_GROUPS[0].routes.map((r) => r.label)).toEqual(["AI 工作台", "创作流程"]);
    expect(findRouteByPathname("/creation").id).toBe("creation");
    for (const route of SOP_ROUTES) {
      expect(route.path).toBe("/creation/" + route.id);
      expect(findRouteByPathname(route.path)).toBe(route);
      expect(findRouteByPathname("/" + route.id)).toBe(route);
    }
    expect(findRouteByPathname("/creation/studio/classic").id).toBe("studio");
  });

  it("resolves active route metadata from pathname including nested settings routes", () => {
    expect(findRouteByPathname("/dashboard").id).toBe("dashboard");
    expect(findRouteByPathname("/publishing/task-1").id).toBe("publishing");
    expect(findRouteByPathname("/adapters").id).toBe("adapters");
    expect(findRouteByPathname("/browser").id).toBe("browser");
    expect(findRouteByPathname("/creator-centers").id).toBe("creator-centers");
    expect(findRouteByPathname("/ecosystem").id).toBe("ecosystem");
    expect(findRouteByPathname("/settings").id).toBe("settings");
    expect(findRouteByPathname("/settings/ai").id).toBe("settings-ai");
    expect(findRouteByPathname("/settings/diagnostics").id).toBe("settings-diagnostics");
    expect(findRouteByPathname("/unknown").id).toBe("studio");
  });

  it("marks route availability and exact matching for parent routes with children", () => {
    const settings = findRouteByPathname("/settings");
    const aiSettings = findRouteByPathname("/settings/ai");
    const platforms = findRouteByPathname("/platforms");
    const adapters = findRouteByPathname("/adapters");

    expect(settings.availability).toBe("available");
    expect(settings.exact).toBe(true);
    expect(aiSettings.availability).toBe("available");
    expect(platforms.availability).toBe("available");
    expect(platforms.milestone).toBe("M3");
    expect(adapters.availability).toBe("available");
    expect(adapters.milestone).toBe("M4");
  });
});
