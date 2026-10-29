import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "./features/auth/auth-context.js";
import { RequireAuth } from "./features/auth/RequireAuth.js";
import { LoginPage } from "./features/auth/LoginPage.js";
import { RegisterPage } from "./features/auth/RegisterPage.js";
import { AppShell } from "./features/layout/AppShell.js";
import { DashboardPage } from "./features/dashboard/DashboardPage.js";
import { VideoSubmitForm } from "./features/videos/VideoSubmitForm.js";
import { VideoListPage } from "./features/videos/VideoListPage.js";
import { PipelineTrackerPage } from "./features/pipeline/PipelineTrackerPage.js";
import { CandidateGrid } from "./features/candidates/CandidateGrid.js";
import { ShortEditorPage } from "./features/editor/ShortEditorPage.js";
import { YouTubeAccountPage } from "./features/youtube/YouTubeAccountPage.js";
import { SettingsPage } from "./features/settings/SettingsPage.js";
import { NotFoundPage } from "./features/misc/NotFoundPage.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30, // 30 seconds
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Protected Studio Routes */}
            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/submit" element={<VideoSubmitForm />} />
              <Route path="/videos" element={<VideoListPage />} />
              <Route path="/videos/:id/tracker" element={<PipelineTrackerPage />} />
              <Route path="/videos/:id/candidates" element={<CandidateGrid />} />
              <Route path="/shorts/:id/edit" element={<ShortEditorPage />} />
              <Route path="/youtube" element={<YouTubeAccountPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            {/* 404 Catch-All */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster theme="dark" position="bottom-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
