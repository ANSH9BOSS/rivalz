import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { PUBLIC_ROUTES } from './config/routes';
import { CONCEPT_THEMES } from './design-system/themes/concepts';
import { AudioProvider } from './engine/audio/AudioContext';
import { CursorProvider } from './engine/cursor/CursorContext';
import { IntroProvider } from './engine/intro/IntroContext';
import { PerformanceProvider } from './engine/performance/PerformanceContext';
import { PublicLayout } from './layouts/public/PublicLayout';
import { CinematicLoader } from './components/transitions/CinematicLoader';
import { RouteTransitionShell } from './components/transitions/RouteTransitionShell';
import { HomePage } from './pages/HomePage';

const ConceptsPage = React.lazy(() =>
  import('./pages/ConceptsPage').then((m) => ({ default: m.ConceptsPage })),
);
const ConceptDetailPage = React.lazy(() =>
  import('./pages/ConceptDetailPage').then((m) => ({
    default: m.ConceptDetailPage,
  })),
);
const PlaceholderRoutePage = React.lazy(() =>
  import('./pages/PlaceholderRoutePage').then((m) => ({
    default: m.PlaceholderRoutePage,
  })),
);
const ApplyPage = React.lazy(() =>
  import('./pages/ApplyPage').then((m) => ({ default: m.ApplyPage })),
);
const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);

const RouteFallback: React.FC = () => (
  <div className="min-h-[60vh] flex items-center justify-center bg-[#08080B] text-xs font-medium text-[#76737D]">
    Loading...
  </div>
);

const AppRoutes: React.FC<{ onHeroReady: () => void }> = ({ onHeroReady }) => {
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');

  const routeMeta = PUBLIC_ROUTES.find((r) => r.path === location.pathname);
  const transitionKind = routeMeta?.transition || 'luxury';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Ensure non-home routes resolve the initial loader immediately
  useEffect(() => {
    if (location.pathname !== '/') {
      onHeroReady();
    }
  }, [location.pathname, onHeroReady]);

  if (isDashboard) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <RouteTransitionShell
          routeKey={location.pathname}
          transitionKind="dashboard"
        >
          <DashboardPage />
        </RouteTransitionShell>
      </Suspense>
    );
  }

  let conceptAttr: string | undefined;
  let accentHex: string | undefined;

  if (location.pathname === '/concepts/corrupted') {
    conceptAttr = 'corrupted';
    accentHex = CONCEPT_THEMES.corrupted.palette.accent;
  } else if (location.pathname === '/concepts/ranked') {
    conceptAttr = 'ranked';
    accentHex = CONCEPT_THEMES.ranked.palette.accent;
  } else if (location.pathname === '/concepts/weapons') {
    conceptAttr = 'weapons';
    accentHex = CONCEPT_THEMES.weapons.palette.accent;
  }

  return (
    <PublicLayout conceptAttribute={conceptAttr} accentHex={accentHex}>
      <Suspense fallback={<RouteFallback />}>
        <AnimatePresence mode="wait">
          <RouteTransitionShell
            key={location.pathname}
            routeKey={location.pathname}
            transitionKind={transitionKind}
          >
            <Routes location={location}>
              <Route
                path="/"
                element={<HomePage onHeroReady={onHeroReady} />}
              />
              <Route path="/concepts" element={<ConceptsPage />} />
              <Route
                path="/concepts/corrupted"
                element={<ConceptDetailPage conceptId="corrupted" />}
              />
              <Route
                path="/concepts/ranked"
                element={<ConceptDetailPage conceptId="ranked" />}
              />
              <Route
                path="/concepts/weapons"
                element={<ConceptDetailPage conceptId="weapons" />}
              />
              <Route
                path="/rules"
                element={
                  <PlaceholderRoutePage
                    title="Server Rules"
                    eyebrow="Semi-Private Governance"
                    summary="Official RivalzSmp conduct, 10-player team limits, and competitive fair-play regulations published by the administration."
                    integrationTarget="static-pending"
                  />
                }
              />
              <Route path="/apply" element={<ApplyPage />} />
              <Route
                path="/kit-rules"
                element={
                  <PlaceholderRoutePage
                    title="Kit Rules"
                    eyebrow="Competitive Format"
                    summary="Maces are unlimited, subject to existing approved kit rules. Full enchantment and item specifications will be synced directly from the server team."
                    integrationTarget="static-pending"
                  />
                }
              />
              <Route
                path="/recipes"
                element={
                  <PlaceholderRoutePage
                    title="Custom Recipes"
                    eyebrow="Crafting Schematics"
                    summary="Verified RivalzSmp crafting schematics and ingredient matrices will appear here upon release."
                    integrationTarget="static-pending"
                  />
                }
              />
              <Route
                path="/status"
                element={
                  <PlaceholderRoutePage
                    title="Server Status"
                    eyebrow="Semi-Private Node"
                    summary="Authorized status diagnostics and connection details for play.rivalzsmp.fun."
                    integrationTarget="minecraft"
                  />
                }
              />
              <Route
                path="/community"
                element={
                  <PlaceholderRoutePage
                    title="Community"
                    eyebrow="Survival · Competition · Community"
                    summary="Connect with RivalzSmp community announcements on Discord. Joining Discord does not automatically grant Minecraft server access."
                    integrationTarget="discord"
                    showDiscordAction
                  />
                }
              />
              <Route
                path="/leaderboards"
                element={
                  <PlaceholderRoutePage
                    title="Leaderboards"
                    eyebrow="Competitive Standings"
                    summary="Verified ELO, combat, and seasonal progression rankings streamed from the RivalzSmp database."
                    integrationTarget="minecraft"
                  />
                }
              />
              <Route
                path="/staff"
                element={
                  <PlaceholderRoutePage
                    title="Staff Roster"
                    eyebrow="Administration"
                    summary="Verified administrators, moderators, and community operators synced with the RivalzSmp Discord role registry."
                    integrationTarget="discord"
                  />
                }
              />
              <Route
                path="/support"
                element={
                  <PlaceholderRoutePage
                    title="Support"
                    eyebrow="Player Assistance"
                    summary="Ticket submission and appeal workflows connected to the RivalzSmp Discord support bridge."
                    integrationTarget="discord"
                    showDiscordAction
                  />
                }
              />
              <Route
                path="/changelog"
                element={
                  <PlaceholderRoutePage
                    title="Changelog"
                    eyebrow="Release History"
                    summary="Platform updates, balance adjustments, and deployment notes published by ANSH9BOSS and the RivalzSmp team."
                    integrationTarget="discord"
                  />
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RouteTransitionShell>
        </AnimatePresence>
      </Suspense>
    </PublicLayout>
  );
};

export default function App() {
  const [assetsReady, setAssetsReady] = useState(false);

  const handleHeroReady = useCallback(() => {
    setAssetsReady(true);
  }, []);

  // Safety ceiling so non-WebGL or delayed environments never stall the loader
  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => setAssetsReady(true), 1600);
    return () => window.clearTimeout(fallbackTimer);
  }, []);

  return (
    <PerformanceProvider>
      <AudioProvider>
        <CursorProvider>
          <IntroProvider>
            <BrowserRouter>
              <CinematicLoader assetsReady={assetsReady} />
              <AppRoutes onHeroReady={handleHeroReady} />
            </BrowserRouter>
          </IntroProvider>
        </CursorProvider>
      </AudioProvider>
    </PerformanceProvider>
  );
}
