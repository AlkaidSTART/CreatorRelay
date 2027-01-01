import { lazy } from "react";
import {
  BrowserWorkspace,
  BrowserRouteListener,
} from "@/features/creator-center/BrowserRouteListener";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";

import { SOP_ROUTES } from "./navigation";

const AdaptersPage = lazy(() =>
  import("@/views/adapters").then((m) => ({ default: m.AdaptersPage })),
);
const AiSettingsPage = lazy(() =>
  import("@/views/settings/ai").then((m) => ({ default: m.AiSettingsPage })),
);
const AnalyticsPage = lazy(() =>
  import("@/views/analytics").then((m) => ({ default: m.AnalyticsPage })),
);
const AssistantPage = lazy(() =>
  import("@/views/assistant").then((m) => ({ default: m.AssistantPage })),
);
const ContentPage = lazy(() => import("@/views/content").then((m) => ({ default: m.ContentPage })));
const ContentStudioPage = lazy(() =>
  import("@/views/studio").then((m) => ({ default: m.ContentStudioPage })),
);
const CreatorCentersPage = lazy(() =>
  import("@/views/creator-centers").then((m) => ({ default: m.CreatorCentersPage })),
);
const DashboardPage = lazy(() =>
  import("@/views/dashboard").then((m) => ({ default: m.DashboardPage })),
);
const DiagnosticsPage = lazy(() =>
  import("@/views/settings/diagnostics").then((m) => ({ default: m.DiagnosticsPage })),
);
const EcosystemPage = lazy(() =>
  import("@/views/ecosystem").then((m) => ({ default: m.EcosystemPage })),
);
const PlatformsPage = lazy(() =>
  import("@/views/platforms").then((m) => ({ default: m.PlatformsPage })),
);
const PublishingPage = lazy(() =>
  import("@/views/publishing").then((m) => ({ default: m.PublishingPage })),
);
const SettingsPage = lazy(() =>
  import("@/views/settings").then((m) => ({ default: m.SettingsPage })),
);
const StudioPage = lazy(() =>
  import("@/views/studio/classic").then((m) => ({ default: m.StudioPage })),
);
const Workbench = lazy(() => import("@/views/workbench").then((m) => ({ default: m.Workbench })));

function LegacyCreationLink() {
  const { pathname, search, hash, state } = useLocation();
  return <Navigate replace state={state} to={{ pathname: "/creation" + pathname, search, hash }} />;
}

function App() {
  return (
    <HashRouter>
      <BrowserRouteListener />
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/workbench" element={<Workbench />} />
          <Route path="/creation">
            <Route index element={<Navigate to="platforms" replace />} />
            <Route path="platforms" element={<PlatformsPage />} />
            <Route path="studio" element={<ContentStudioPage />} />
            <Route path="studio/classic" element={<StudioPage />} />
            <Route path="publishing" element={<PublishingPage />} />
            <Route path="content" element={<ContentPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
          </Route>
          {SOP_ROUTES.map((route) => (
            <Route key={route.id} path={"/" + route.id} element={<LegacyCreationLink />} />
          ))}
          <Route path="/studio/classic" element={<LegacyCreationLink />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/adapters" element={<AdaptersPage />} />
          <Route path="/browser" element={<BrowserWorkspace />} />
          <Route path="/creator-centers" element={<CreatorCentersPage />} />
          <Route path="/ecosystem" element={<EcosystemPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/ai" element={<AiSettingsPage />} />
          <Route path="/settings/diagnostics" element={<DiagnosticsPage />} />
          <Route path="*" element={<Navigate to="/creation/studio" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
