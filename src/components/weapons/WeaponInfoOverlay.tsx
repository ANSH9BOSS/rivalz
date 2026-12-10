import React from 'react';
import { X } from 'lucide-react';
import type { WeaponsSmpEntry } from '../../data/weaponsSmpRegistry';

interface WeaponInfoOverlayProps {
  open: boolean;
  weapon: WeaponsSmpEntry;
  onClose: () => void;
}

export const WeaponInfoOverlay: React.FC<WeaponInfoOverlayProps> = ({
  open,
  weapon,
  onClose,
}) => {
  if (!open) return null;

  const accent = weapon.visualFx.primaryHex;
  const categoryLabel =
    weapon.category === 'core'
      ? 'Core Weapon'
      : weapon.category === 'season'
        ? 'Season Blade'
        : 'Relic';

  return (
    <aside
      aria-label={`${weapon.name} specifications`}
      className="fixed right-4 md:right-8 bottom-24 z-30 w-[calc(100vw-2rem)] sm:w-[360px] max-h-[68dvh] overflow-y-auto bg-[#070709]/96 border border-white/15 text-[#F4F2F7] p-5 pointer-events-auto"
      style={{ borderTopColor: accent, borderTopWidth: '2px' }}
    >
      <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/10">
        <div>
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.22em] text-[#8E8A96]">
            {String(weapon.index).padStart(2, '0')} · {categoryLabel}
          </div>
          <h3 className="mt-1 font-display text-2xl tracking-[0.02em] uppercase text-[#FFFFFF]">
            {weapon.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close weapon specifications"
          data-cursor="button-hover"
          className="p-1.5 text-[#8E8A96] hover:text-[#FFFFFF] transition-colors rivalz-focus"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#7A7682]">
            Damage
          </div>
          <div className="mt-1 text-xs font-mono-tech text-[#ECE9F2]">
            {weapon.stats.damage}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#7A7682]">
            Attack Speed
          </div>
          <div className="mt-1 text-xs font-mono-tech text-[#ECE9F2]">
            {weapon.stats.attackSpeed}
          </div>
        </div>
      </div>

      {weapon.stats.enchantments.length > 0 && (
        <div className="mt-4 pb-4 border-b border-white/10">
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#7A7682]">
            Enchantments
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {weapon.stats.enchantments.map((enc) => (
              <span
                key={enc}
                className="px-2 py-0.5 bg-white/[0.04] border border-white/12 text-[11px] font-mono-tech text-[#DAD6E2]"
              >
                {enc}
              </span>
            ))}
          </div>
        </div>
      )}

      {weapon.stats.passiveEffects.length > 0 && (
        <div className="mt-4 pb-4 border-b border-white/10">
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#7A7682]">
            Passive Effects
          </div>
          <ul className="mt-2 space-y-1.5 text-xs text-[#C8C3D0]">
            {weapon.stats.passiveEffects.map((eff) => (
              <li
                key={eff}
                className="pl-2.5 border-l"
                style={{ borderLeftColor: accent }}
              >
                {eff}
              </li>
            ))}
          </ul>
        </div>
      )}

      {weapon.abilities.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#7A7682]">
            Abilities
          </div>
          {weapon.abilities.map((ab) => (
            <div
              key={ab.id}
              className="p-3 bg-white/[0.025] border border-white/10 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#FFFFFF]">
                  {ab.name}
                </span>
                <span
                  className="text-[10px] font-mono-tech uppercase tracking-[0.14em]"
                  style={{ color: accent }}
                >
                  {ab.trigger} · {ab.cooldownSec}s CD
                </span>
              </div>
              <p className="rivalz-prose text-[11px] leading-relaxed text-[#A8A3B3]">
                {ab.summaryNote}
              </p>
            </div>
          ))}
        </div>
      )}

      {(weapon.stats.unlockRequirement || weapon.stats.upgradeCondition) && (
        <div className="mt-4 pt-3 border-t border-white/10 space-y-1 text-[11px] font-mono-tech">
          {weapon.stats.unlockRequirement && (
            <div className="text-[#E8C57B]">{weapon.stats.unlockRequirement}</div>
          )}
          {weapon.stats.upgradeCondition && (
            <div className="text-[#9FD6BD]">{weapon.stats.upgradeCondition}</div>
          )}
        </div>
      )}
    </aside>
  );
};
