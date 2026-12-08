import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArrowLeft,
  BellRing,
  FileText,
  Gavel,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  ShieldAlert,
  Sliders,
  UserCheck,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { DASHBOARD_SECTIONS, type DashboardNavItem } from '../../config/routes';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { RivalzLogo } from '../../components/brand/RivalzLogo';

interface DashboardLayoutProps {
  activeSection: string;
  onSelectSection: (sectionId: string) => void;
  children: React.ReactNode;
}

const SECTION_ICONS: Record<string, React.ReactNode> = {
  overview: <LayoutDashboard size={16} />,
  security: <Shield size={16} />,
  'anti-nuke': <ShieldAlert size={16} />,
  automod: <BellRing size={16} />,
  moderation: <Gavel size={16} />,
  logging: <FileText size={16} />,
  tickets: <MessageSquare size={16} />,
  'staff-applications': <UserCheck size={16} />,
  'server-status': <Activity size={16} />,
  'panel-management': <Sliders size={16} />,
  backups: <Archive size={16} />,
  settings: <Settings size={16} />,
};

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeSection,
  onSelectSection,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { navigateWithTransition } = useRouteTransition();

  const currentItem =
    DASHBOARD_SECTIONS.find((s) => s.id === activeSection) ||
    DASHBOARD_SECTIONS[0];

  const groups: Array<DashboardNavItem['group']> = [
    'Operations',
    'Protection',
    'Community',
    'System',
  ];

  const renderNavContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between px-4 py-5 border-b border-white/10">
          <RivalzLogo size="sm" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-[#C9C9C9] hover:text-[#F5F5F5]"
            aria-label="Close dashboard navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-white/10 bg-[#101010]">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#C4A5FF]">
            Non-Operational Preview
          </p>
          <p className="mt-0.5 text-xs text-[#7E7E86]">
            Discord OAuth2 required for live control
          </p>
        </div>

        <nav aria-label="Dashboard sections" className="px-3 py-4 space-y-5">
          {groups.map((group) => {
            const items = DASHBOARD_SECTIONS.filter((s) => s.group === group);
            return (
              <div key={group}>
                <p className="px-2.5 pb-1.5 font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#7E7E86]">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = item.id === activeSection;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectSection(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-2.5 py-2 text-left text-xs font-medium rounded-md transition-colors min-h-[38px] rivalz-focus ${
                          active
                            ? 'bg-[#151515] text-[#F5F5F5] border border-white/15'
                            : 'text-[#C9C9C9]/80 hover:text-[#F5F5F5] hover:bg-white/5 border border-transparent'
                        }`}
                      >
                        <span
                          className={
                            active ? 'text-[#853CFF]' : 'text-[#7E7E86]'
                          }
                        >
                          {SECTION_ICONS[item.id]}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10">
        <Link
          to="/"
          onClick={(e) => {
            if (
              e.metaKey ||
              e.ctrlKey ||
              e.shiftKey ||
              e.altKey ||
              e.button !== 0
            ) {
              return;
            }
            e.preventDefault();
            navigateWithTransition('/');
          }}
          className="inline-flex items-center gap-2 text-xs font-mono-tech text-[#A4A0AC] hover:text-[#F4F2F7] transition-colors rivalz-focus"
        >
          <ArrowLeft size={14} />
          <span>Public Website</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080808] text-[#F5F5F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-white/10 bg-[#0B0B0D]">
        {renderNavContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/75"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[#0B0B0D] border-r border-white/10 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-white/10 bg-[#0B0B0D] px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 border border-white/12 bg-[#151515] text-[#F5F5F5]"
              aria-label="Open dashboard menu"
            >
              <Menu size={16} />
            </button>
            <div className="flex items-center gap-2 text-xs font-mono-tech truncate">
              <span className="text-[#7E7E86] hidden sm:inline">
                {BRAND_CONFIG.name}
              </span>
              <span className="text-[#7E7E86] hidden sm:inline">/</span>
              <span className="text-[#7E7E86]">{currentItem.group}</span>
              <span className="text-[#7E7E86]">/</span>
              <span className="text-[#F5F5F5] font-medium truncate">
                {currentItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#7E7E86]">
              Auth: Discord OAuth2 Pending
            </span>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-8 lg:p-10 max-w-[1200px] w-full">
          {children}
        </main>
      </div>
    </div>
  );
};
