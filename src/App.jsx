import { lazy, Suspense, useSyncExternalStore } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import AuthPage from "./pages/AuthPage";
import BrowsePage from "./pages/BrowsePage";
import ComposerPage from "./pages/ComposerPage";
import NotFoundPage from "./pages/NotFoundPage";
import ProfilePage from "./pages/ProfilePage";
import SocialPage from "./pages/SocialPage";
import ZibaldonePage from "./pages/ZibaldonePage";
import { getLanguage, subscribeToLanguage } from "./lib/i18n";

// Loaded only when opened: the charts library alone is half of the bundle.
const ImportPage = lazy(() => import("./pages/ImportPage"));
const RequestsPage = lazy(() => import("./pages/RequestsPage"));
const StatsPage = lazy(() => import("./pages/StatsPage"));

function LazyPage({ children }) {
  return (
    <Suspense
      fallback={
        <main className="page">
          <div className="skeleton skeleton-title" />
        </main>
      }
    >
      {children}
    </Suspense>
  );
}

function App() {
  // A new key rebuilds every page, so all texts change language at once.
  const language = useSyncExternalStore(subscribeToLanguage, getLanguage);

  return (
    <Routes key={language}>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Navigate to="/browse" replace />} />
        <Route path="browse" element={<BrowsePage />} />
        <Route path="zibaldone" element={<ZibaldonePage />} />
        <Route path="composer/:composerId" element={<ComposerPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="stats"
          element={
            <LazyPage>
              <StatsPage />
            </LazyPage>
          }
        />
        <Route
          path="import"
          element={
            <LazyPage>
              <ImportPage />
            </LazyPage>
          }
        />
        <Route
          path="requests"
          element={
            <LazyPage>
              <RequestsPage />
            </LazyPage>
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
