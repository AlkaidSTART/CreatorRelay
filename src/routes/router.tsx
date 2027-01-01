import { BrowserWorkspace, BrowserRouteListener } from "@/features/creator-center/BrowserWorkspace";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { AdaptersPage } from "@/views/adapters";
import { AiSettingsPage } from "@/views/settings/ai";
import { AnalyticsPage } from "@/views/analytics";
import { AssistantPage } from "@/views/assistant";
import { ContentPage } from "@/views/content";
import { ContentStudioPage } from "@/views/studio";
import { CreatorCentersPage } from "@/views/creator-centers";
import { DashboardPage } from "@/views/dashboard";
import { DiagnosticsPage } from "@/views/settings/diagnostics";
import { EcosystemPage } from "@/views/ecosystem";
import { PlatformsPage } from "@/views/platforms";
import { PublishingPage } from "@/views/publishing";
import { SettingsPage } from "@/views/settings";
import { StudioPage } from "@/views/studio/classic";
import { Workbench } from "@/views/workbench";

import { SOP_ROUTES } from "./navigation";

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
