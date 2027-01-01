import { BrowserWorkspace, BrowserRouteListener } from "@/features/creator-center/BrowserWorkspace";
import { HashRouter, Navigate, Route, Routes } from "react-router";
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

function App() {
  return (
    <HashRouter>
      <BrowserRouteListener />
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/workbench" element={<Workbench />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/studio" element={<ContentStudioPage />} />
          <Route path="/studio/classic" element={<StudioPage />} />
          <Route path="/publishing" element={<PublishingPage />} />
          <Route path="/content" element={<ContentPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/platforms" element={<PlatformsPage />} />
          <Route path="/adapters" element={<AdaptersPage />} />
          <Route path="/browser" element={<BrowserWorkspace />} />
          <Route path="/creator-centers" element={<CreatorCentersPage />} />
          <Route path="/ecosystem" element={<EcosystemPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/ai" element={<AiSettingsPage />} />
          <Route path="/settings/diagnostics" element={<DiagnosticsPage />} />
          <Route path="*" element={<Navigate to="/studio" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
