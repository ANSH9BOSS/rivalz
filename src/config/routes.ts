import type { RouteDefinition } from '../types/brand';

export const PUBLIC_ROUTES: RouteDefinition[] = [
  {
    path: '/',
    label: 'Home',
    description: 'RivalzSmp primary experience',
    transition: 'home',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/concepts',
    label: 'Concepts',
    description: 'Corrupted, Ranked, and Weapons SMP visual directions',
    transition: 'concepts',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/concepts/corrupted',
    label: 'Corrupted SMP',
    description: 'Deep violet obsidian & crystalline concept direction',
    transition: 'corrupted',
    showInMenu: false,
  },
  {
    path: '/concepts/ranked',
    label: 'Ranked SMP',
    description: 'Precision silver, ivory, and restrained gold competitive direction',
    transition: 'ranked',
    showInMenu: false,
  },
  {
    path: '/concepts/weapons',
    label: 'Weapons SMP',
    description: 'Forged dark steel & ember sculptural direction',
    transition: 'weapons',
    showInMenu: false,
  },
  {
    path: '/rules',
    label: 'Rules',
    description: 'Server conduct and governance',
    transition: 'rules',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/apply',
    label: 'Apply',
    description: 'Semi-private SMP membership portal',
    transition: 'support',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/kit-rules',
    label: 'Kit Rules',
    description: 'Competitive kit constraints',
    transition: 'kit-rules',
    showInMenu: true,
  },
  {
    path: '/recipes',
    label: 'Recipes',
    description: 'Custom 3D crafting schematics',
    transition: 'recipes',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/community',
    label: 'Community',
    description: 'Verified read-only Rivalz SMP Discord community viewer and announcements',
    transition: 'support',
    showInMenu: true,
  },
  {
    path: '/events',
    label: 'Events',
    description: 'Competitive tournaments, community showcases, and live Rivalz SMP schedules',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/events/:eventId',
    label: 'Event Details',
    description: 'Verified tournament schedule, phase brackets, rules, and roster details',
    transition: 'competitive',
    showInMenu: false,
  },
  {
    path: '/support',
    label: 'Support',
    description: 'Community assistance and Discord portal',
    transition: 'support',
    showInMenu: true,
  },
  {
    path: '/leaderboards',
    label: 'Leaderboards',
    description: 'Rivalz Dominion live competitive standings',
    transition: 'competitive',
    showInTopNav: true,
    showInMenu: true,
  },
  {
    path: '/players',
    label: 'Players',
    description: 'Registered Rivalz SMP player directory and profiles',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/teams',
    label: 'Teams',
    description: 'Registered Rivalz SMP competitive rosters and formations',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/hall-of-fame',
    label: 'Hall of Fame',
    description: 'Verified Rivalz record holders and historical champions',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/compare',
    label: 'Compare',
    description: 'Head-to-head player and team telemetry comparison',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/activity',
    label: 'Live Activity',
    description: 'Real-time Rivalz Core WebSocket telemetry and server event stream',
    transition: 'competitive',
    showInMenu: true,
  },
  {
    path: '/status',
    label: 'Server Status',
    description: 'Real-time Rivalz Core server telemetry and TPS diagnostics',
    transition: 'status',
    showInMenu: true,
  },
  {
    path: '/changelog',
    label: 'Changelog',
    description: 'Platform release notes',
    transition: 'rules',
    showInMenu: true,
  },
];

export interface DashboardNavItem {
  id: string;
  label: string;
  group: 'Operations' | 'Protection' | 'Community' | 'System';
  description: string;
}

export const DASHBOARD_SECTIONS: DashboardNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    group: 'Operations',
    description: 'High-level operational readiness and integration status.',
  },
  {
    id: 'security',
    label: 'Security',
    group: 'Protection',
    description: 'Discord OAuth2 authorization policies and access logs.',
  },
  {
    id: 'anti-nuke',
    label: 'Anti-Nuke',
    group: 'Protection',
    description: 'Automated guild structural protection thresholds.',
  },
  {
    id: 'automod',
    label: 'AutoMod',
    group: 'Protection',
    description: 'Automated message filtering and raid mitigation.',
  },
  {
    id: 'moderation',
    label: 'Moderation',
    group: 'Protection',
    description: 'Case ledger for warnings, mutes, kicks, and bans.',
  },
  {
    id: 'logging',
    label: 'Logging',
    group: 'Operations',
    description: 'Audit trails across server and Discord channels.',
  },
  {
    id: 'tickets',
    label: 'Tickets',
    group: 'Community',
    description: 'Player support queue synced with the Discord bot.',
  },
  {
    id: 'staff-applications',
    label: 'Staff Applications',
    group: 'Community',
    description: 'Candidate review pipeline and role assignments.',
  },
  {
    id: 'server-status',
    label: 'Server Status',
    group: 'System',
    description: 'Minecraft node reachability and TPS diagnostics.',
  },
  {
    id: 'panel-management',
    label: 'Panel Management',
    group: 'System',
    description: 'Role-gated panel permissions and webhook endpoints.',
  },
  {
    id: 'backups',
    label: 'Backups',
    group: 'System',
    description: 'World snapshot scheduling and verification archives.',
  },
  {
    id: 'settings',
    label: 'Settings',
    group: 'System',
    description: 'Environment bindings and notification preferences.',
  },
];
