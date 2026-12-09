import React, { Suspense, useCallback, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { PUBLIC_ROUTES } from './config/routes';
import { CONCEPT_THEMES } from './design-system/themes/concepts';
import { AudioProvider } from './engine/audio/AudioContext';
import { CursorProvider } from './engine/cursor/CursorContext';
import { IntroProvider } from './engine/intro/IntroContext';
import { PerformanceProvider } from './engine/performance/PerformanceContext';
import { CinematicDirectorProvider } from './engine/director/CinematicDirectorContext';
import { TransitionProvider } from './engine/transitions/TransitionContext';
import { PublicLayout } from './layouts/public/PublicLayout';
import { CinematicLoader } from './components/transitions/CinematicLoader';
import { CinematicTransitionEngine } from './components/transitions/CinematicTransitionEngine';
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
const CorruptedExperiencePage = React.lazy(() =>
  import('./pages/CorruptedExperiencePage').then((m) => ({
    default: m.CorruptedExperiencePage,
  })),
);
const RankedExperiencePage = React.lazy(() =>
  import('./pages/RankedExperiencePage').then((m) => ({
    default: m.RankedExperiencePage,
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

const RouteFallback: React.FC = () => (
  <div className="min-h-[60vh] flex items-center justify-center bg-[#08070B] text-xs font-medium text-[#726E7C]">
    Loading...
  </div>
);

const AppRoutes: React.FC<{ onHeroReady: () => void }> = ({ onHeroReady }) => {
  const location = useLocation();

  const routeMeta = PUBLIC_ROUTES.find((r) => r.path === location.pathname);
  const transitionKind = routeMeta?.transition || 'luxury';

  // Ensure non-home routes resolve the initial loader immediately
  useEffect(() => {
    if (location.pathname !== '/') {
      onHeroReady();
    }
  }, [location.pathname, onHeroReady]);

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
              element={<CorruptedExperiencePage />}
            />
            <Route
              path="/concepts/ranked"
              element={<RankedExperiencePage />}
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
                  summary="Official RivalzSmp conduct, 10-player team limits, and competitive fair-play regulations."
                  facts={[
                    { label: 'Format', value: 'Semi-Private Competitive SMP' },
                    { label: 'Team Cap', value: '10 Players Maximum' },
                    { label: 'Maces', value: 'Unlimited under approved kit rules' },
                  ]}
                  minecraftAssetId="minecraft:enchanted_book"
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
                  summary="Approved weapon classes, Mace permissions, and combat loadout constraints."
                  facts={[
                    { label: 'Mace Policy', value: 'Unlimited under approved kit rules' },
                    { label: 'Ranked Exclusive', value: 'Hierarchy Hammer (#1 Only)' },
                    { label: 'Team Cap', value: '10 Players' },
                  ]}
                  minecraftAssetId="minecraft:mace"
                />
              }
            />
            <Route
              path="/recipes"
              element={
                <PlaceholderRoutePage
                  title="Crafting & Items"
                  eyebrow="SMP Reference"
                  summary="Corrupted SMP Rebirth schematics and verified Ranked SMP artifact restrictions."
                  facts={[
                    { label: 'Corrupted Rebirth', value: 'Obsidian Altar · Watt 5 Restore' },
                    { label: 'Ranked Crafting', value: 'No custom item recipes' },
                    { label: 'Artifact Drop', value: 'Drop & storage restricted' },
                  ]}
                  minecraftAssetId="minecraft:netherite_ingot"
                />
              }
            />
            <Route
              path="/community"
              element={
                <PlaceholderRoutePage
                  title="Community"
                  eyebrow="Survival · Competition · Community"
                  summary="Connect with RivalzSmp announcements and competitive coordination on Discord."
                  facts={[
                    { label: 'Server Address', value: 'play.rivalzsmp.fun' },
                    { label: 'Developer', value: 'ANSH9BOSS' },
                  ]}
                  showDiscordAction
                />
              }
            />
            <Route
              path="/support"
              element={
                <PlaceholderRoutePage
                  title="Support"
                  eyebrow="Player Assistance"
                  summary="Contact server administration through the official RivalzSmp Discord portal."
                  facts={[
                    { label: 'Access', value: 'Semi-Private Review' },
                    { label: 'Address', value: 'play.rivalzsmp.fun' },
                  ]}
                  showDiscordAction
                />
              }
            />
            <Route
              path="/changelog"
              element={
                <PlaceholderRoutePage
                  title="Changelog"
                  eyebrow="Platform Updates"
                  summary="Interactive showcase updates for Corrupted SMP, Ranked SMP, and Weapons SMP."
                  facts={[
                    { label: 'Corrupted SMP', value: 'Watt Engine (-3..+5) & Altar' },
                    { label: 'Ranked SMP', value: '30 Ranks, Hammer, Spear & Egg' },
                  ]}
                />
              }
            />
            {/* Deferred server-connected interfaces redirect cleanly until bridge integration */}
            <Route path="/status" element={<Navigate to="/" replace />} />
            <Route path="/leaderboards" element={<Navigate to="/" replace />} />
            <Route path="/staff" element={<Navigate to="/" replace />} />
            <Route path="/dashboard" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </RouteTransitionShell>
      </Suspense>
    </PublicLayout>
  );
};

export default function App() {
  const handleHeroReady = useCallback(() => {
    // Handled natively via IntroContext scenePrep substages
  }, []);

  return (
    <PerformanceProvider>
      <AudioProvider>
        <CursorProvider>
          <IntroProvider>
            <BrowserRouter>
              <CinematicDirectorProvider>
                <TransitionProvider>
                  <CinematicLoader />
                  <CinematicTransitionEngine />
                  <AppRoutes onHeroReady={handleHeroReady} />
                </TransitionProvider>
              </CinematicDirectorProvider>
            </BrowserRouter>
          </IntroProvider>
        </CursorProvider>
      </AudioProvider>
    </PerformanceProvider>
  );
}
