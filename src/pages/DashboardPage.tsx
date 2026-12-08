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
            <p className="text-xs font-medium text-[#A855F7] mb-1.5">
              {current.group} Module
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-[-0.02em] text-[#F4F2F7]">
              {current.label}
            </h1>
            <p className="mt-1.5 text-sm text-[#A4A0AC]">
              {current.description}
            </p>
          </div>

          <Button variant="dashboard" disabled>
            Discord OAuth2 Required
          </Button>
        </div>

        {/* Non-operational preview state */}
        <div className="border border-white/12 bg-[#121017] p-6 md:p-8 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <span className="font-mono-tech text-xs text-[#F4F2F7]">
              Integration Status: Preview Mode
            </span>
            <span className="font-mono-tech text-xs text-[#726E7C]">
              {BRAND_CONFIG.serverAddress}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#A4A0AC] max-w-2xl">
            This {current.label.toLowerCase()} surface is intentionally running
            in a non-operational preview state. No Discord bot credentials,
            private moderation logs, or privileged actions are exposed to the
            browser. Future activation will authenticate operators through
            server-side Discord OAuth2 authorization.
          </p>
        </div>

        {/* Section structural table shell */}
        <div className="border border-white/10 bg-[#08070B]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
            <span className="font-mono-tech text-xs text-[#A4A0AC]">
              {current.label} Queue & Telemetry
            </span>
            <span className="font-mono-tech text-xs text-[#726E7C] tabular-nums">
              0 records
            </span>
          </div>
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-[#A4A0AC]">
              No live records available while the RivalzSmp backend bridge is
              not connected.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
