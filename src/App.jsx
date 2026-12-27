import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import AuthPage from "./pages/AuthPage";
import BrowsePage from "./pages/BrowsePage";
import ComposerPage from "./pages/ComposerPage";
import NotFoundPage from "./pages/NotFoundPage";
import ProfilePage from "./pages/ProfilePage";
import SocialPage from "./pages/SocialPage";
import ZibaldonePage from "./pages/ZibaldonePage";

// The charts library is half of the bundle: load it only when needed.
const StatsPage = lazy(() => import("./pages/StatsPage"));

function App() {
  return (
    <Routes>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Navigate to="/browse" replace />} />
        <Route path="browse" element={<BrowsePage />} />
        <Route path="zibaldone" element={<ZibaldonePage />} />
        <Route path="composer/:composerId" element={<ComposerPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="stats"
          element={
            <Suspense
              fallback={
                <main className="page">
                  <div className="skeleton skeleton-title" />
                </main>
              }
            >
              <StatsPage />
            </Suspense>
          }
        />
        <Route path="social" element={<SocialPage />} />
        <Route path="auth" element={<AuthPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
