import React, { useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { DASHBOARD_SECTIONS } from '../config/routes';
import { DashboardLayout } from '../layouts/dashboard/DashboardLayout';
import { Button } from '../components/ui/Button';

export const DashboardPage: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('overview');

  const current =
    DASHBOARD_SECTIONS.find((s) => s.id === activeSection) ||
    DASHBOARD_SECTIONS[0];

  return (
    <DashboardLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
    >
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C4A5FF] mb-1.5">
              {current.group} Module
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold uppercase tracking-tight text-[#F5F5F5]">
              {current.label}
            </h1>
            <p className="mt-1.5 text-sm text-[#C9C9C9]">
              {current.description}
            </p>
          </div>

          <Button variant="dashboard" disabled>
            Discord OAuth2 Required
          </Button>
        </div>

        {/* Non-operational preview state */}
        <div className="border border-white/12 bg-[#101010] p-6 md:p-8 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <span className="font-mono-tech text-xs uppercase tracking-[0.16em] text-[#F5F5F5]">
              Integration Status: Preview Mode
            </span>
            <span className="font-mono-tech text-xs text-[#7E7E86]">
              {BRAND_CONFIG.serverAddress}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#C9C9C9] max-w-2xl">
            This {current.label.toLowerCase()} surface is intentionally running
            in a non-operational preview state. No Discord bot credentials,
            private moderation logs, or privileged actions are exposed to the
            browser. Future activation will authenticate operators through
            server-side Discord OAuth2 authorization.
          </p>
        </div>

        {/* Section structural table shell */}
        <div className="border border-white/10 bg-[#0B0B0D]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
            <span className="font-mono-tech text-xs uppercase tracking-[0.16em] text-[#C9C9C9]">
              {current.label} Queue & Telemetry
            </span>
            <span className="font-mono-tech text-xs text-[#7E7E86] tabular-nums">
              0 records
            </span>
          </div>
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-[#C9C9C9]">
              No live records available while the RivalzSmp backend bridge is
              not connected.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
