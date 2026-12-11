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
import { InteractionDirectorProvider } from './engine/interaction/InteractionDirector';
import { ContextualCursorRenderer } from './components/interaction/ContextualCursorRenderer';
import { PublicLayout } from './layouts/public/PublicLayout';
import { CinematicLoader } from './components/transitions/CinematicLoader';
import { CinematicTransitionEngine } from './components/transitions/CinematicTransitionEngine';
import { RouteTransitionShell } from './components/transitions/RouteTransitionShell';
import { RouteErrorBoundary } from './components/common/RouteErrorBoundary';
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
const WeaponsExperiencePage = React.lazy(() =>
  import('./pages/WeaponsExperiencePage').then((m) => ({
    default: m.WeaponsExperiencePage,
  })),
);
const RecipesExperiencePage = React.lazy(() =>
  import('./pages/RecipesExperiencePage').then((m) => ({
    default: m.RecipesExperiencePage,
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
const RulesPage = React.lazy(() =>
  import('./pages/RulesPage').then((m) => ({ default: m.RulesPage })),
);
const KitRulesPage = React.lazy(() =>
  import('./pages/KitRulesPage').then((m) => ({ default: m.KitRulesPage })),
);
const LeaderboardsPage = React.lazy(() =>
  import('./pages/LeaderboardsPage').then((m) => ({
    default: m.LeaderboardsPage,
  })),
);
const PlayersDirectoryPage = React.lazy(() =>
  import('./pages/PlayersDirectoryPage').then((m) => ({
    default: m.PlayersDirectoryPage,
  })),
);
const TeamsDirectoryPage = React.lazy(() =>
  import('./pages/TeamsDirectoryPage').then((m) => ({
    default: m.TeamsDirectoryPage,
  })),
);
const PlayerProfilePage = React.lazy(() =>
  import('./pages/PlayerProfilePage').then((m) => ({
    default: m.PlayerProfilePage,
  })),
);
const TeamProfilePage = React.lazy(() =>
  import('./pages/TeamProfilePage').then((m) => ({
    default: m.TeamProfilePage,
  })),
);
const ComparePage = React.lazy(() =>
  import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })),
);
const HallOfFamePage = React.lazy(() =>
  import('./pages/HallOfFamePage').then((m) => ({
    default: m.HallOfFamePage,
  })),
);
const ServerStatusPage = React.lazy(() =>
  import('./pages/ServerStatusPage').then((m) => ({
    default: m.ServerStatusPage,
  })),
);
const ActivityCenterPage = React.lazy(() =>
  import('./pages/ActivityCenterPage').then((m) => ({
    default: m.ActivityCenterPage,
  })),
);
const CommunityPage = React.lazy(() =>
  import('./pages/CommunityPage').then((m) => ({
    default: m.CommunityPage,
  })),
);
const EventsPage = React.lazy(() =>
  import('./pages/EventsPage').then((m) => ({
    default: m.EventsPage,
  })),
);
const EventDetailPage = React.lazy(() =>
  import('./pages/EventDetailPage').then((m) => ({
    default: m.EventDetailPage,
  })),
);
const NotFoundPage = React.lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({
    default: m.NotFoundPage,
  })),
);
import { setRouteSeo } from './utils/seo';

const RouteFallback: React.FC = () => (
  <div className="min-h-[60vh] flex items-center justify-center bg-[#08070B] text-xs font-medium text-[#726E7C]">
    Loading...
  </div>
);

const AppRoutes: React.FC<{ onHeroReady: () => void }> = ({ onHeroReady }) => {
  const location = useLocation();

  const routeMeta = PUBLIC_ROUTES.find((r) => r.path === location.pathname);
  const transitionKind = routeMeta?.transition || 'luxury';

  // Ensure non-home routes resolve the initial loader immediately & update SEO
  useEffect(() => {
    if (location.pathname !== '/') {
      onHeroReady();
    }
    if (routeMeta) {
      setRouteSeo({
        title: `${routeMeta.label} — RivalzSmp`,
        description: routeMeta.description,
        canonicalPath: location.pathname,
      });
    } else if (location.pathname === '/') {
      setRouteSeo({
        title: 'RivalzSmp — Built for Rivals.',
        description:
          'RivalzSmp — An independent semi-private Minecraft SMP built for survival, competition, and community. Connect at play.rivalzsmp.fun.',
        canonicalPath: '/',
      });
    }
  }, [location.pathname, onHeroReady, routeMeta]);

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
  } else if (location.pathname === '/recipes') {
    accentHex = '#8429E8';
  }

  return (
    <PublicLayout conceptAttribute={conceptAttr} accentHex={accentHex}>
      <RouteErrorBoundary resetKey={`${location.pathname}${location.search}`}>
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
              element={<WeaponsExperiencePage />}
            />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="/apply" element={<ApplyPage />} />
            <Route path="/kit-rules" element={<KitRulesPage />} />
            <Route path="/recipes" element={<RecipesExperiencePage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/community/:channelId" element={<CommunityPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:eventId" element={<EventDetailPage />} />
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
            {/* Live Rivalz Core Competitive Routes */}
            <Route path="/leaderboards" element={<LeaderboardsPage />} />
            <Route path="/players" element={<PlayersDirectoryPage />} />
            <Route path="/players/:identifier" element={<PlayerProfilePage />} />
            <Route path="/teams" element={<TeamsDirectoryPage />} />
            <Route path="/teams/:teamId" element={<TeamProfilePage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/hall-of-fame" element={<HallOfFamePage />} />
            <Route path="/activity" element={<ActivityCenterPage />} />
            <Route path="/status" element={<ServerStatusPage />} />
            <Route path="/staff" element={<Navigate to="/" replace />} />
            <Route path="/dashboard" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </RouteTransitionShell>
        </Suspense>
      </RouteErrorBoundary>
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
                  <InteractionDirectorProvider>
                    <CinematicLoader />
                    <CinematicTransitionEngine />
                    <ContextualCursorRenderer />
                    <AppRoutes onHeroReady={handleHeroReady} />
                  </InteractionDirectorProvider>
                </TransitionProvider>
              </CinematicDirectorProvider>
            </BrowserRouter>
          </IntroProvider>
        </CursorProvider>
      </AudioProvider>
    </PerformanceProvider>
  );
}
