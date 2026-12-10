import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  WEAPONS_SMP_REGISTRY,
  type WeaponCategory,
  type WeaponsSmpEntry,
} from '../../data/weaponsSmpRegistry';

interface ArsenalDirectoryOverlayProps {
  open: boolean;
  activeWeaponId: string;
  onSelectWeapon: (weaponId: string) => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: 'all' | WeaponCategory; label: string }> = [
  { id: 'all', label: 'All (33)' },
  { id: 'core', label: 'Core (25)' },
  { id: 'season', label: 'Season (3)' },
  { id: 'relic', label: 'Relics (5)' },
];

export const ArsenalDirectoryOverlay: React.FC<ArsenalDirectoryOverlayProps> = ({
  open,
  activeWeaponId,
  onSelectWeapon,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | WeaponCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  const items: WeaponsSmpEntry[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WEAPONS_SMP_REGISTRY.filter((w) => {
      if (category !== 'all' && w.category !== category) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        w.weaponClass.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Weapon Directory"
      className="fixed inset-0 z-50 bg-[#000000]/90 flex justify-end pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:w-[440px] h-full bg-[#060608] border-l border-white/12 flex flex-col">
        <div className="px-6 pt-6 pb-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono-tech uppercase tracking-[0.26em] text-[#847F8E]">
              Arsenal X Directory
            </div>
            <h2 className="mt-1 font-display text-2xl uppercase tracking-[0.03em] text-[#FFFFFF]">
              33 Registered Items
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close directory"
            data-cursor="button-hover"
            className="p-2 text-[#847F8E] hover:text-[#FFFFFF] transition-colors rivalz-focus"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Category Filter */}
        <div className="px-6 py-4 space-y-3 border-b border-white/10">
          <div className="flex items-center border border-white/15 bg-[#0B0B0F] px-3">
            <Search className="w-3.5 h-3.5 text-[#7A7585]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onClose();
                }
              }}
              placeholder="Filter by name, identifier, class..."
              className="w-full bg-transparent px-2.5 py-2 text-xs font-mono-tech text-[#FFFFFF] placeholder:text-[#5F5B68] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-[#7A7585] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 border border-white/12">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`py-2 text-[10px] font-mono-tech uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/10 text-[#FFFFFF]'
                      : 'text-[#847F8E] hover:text-[#D5D0DC]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Scrollable Archive Index List */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {items.length === 0 ? (
            <div className="px-6 py-12 text-xs font-mono-tech text-[#7A7585]">
              No matching weapons found.
            </div>
          ) : (
            items.map((w) => {
              const selected = w.id === activeWeaponId;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    onSelectWeapon(w.id);
                    onClose();
                  }}
                  data-cursor="weapon-selection"
                  data-cursor-accent={w.visualFx.primaryHex}
                  className={`w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left transition-colors rivalz-focus ${
                    selected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="text-[11px] font-mono-tech text-[#6C6776] w-6 shrink-0">
                      {String(w.index).padStart(2, '0')}
                    </span>
                    <span
                      className="w-2 h-2 shrink-0"
                      style={{ backgroundColor: w.visualFx.primaryHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#FFFFFF] truncate">
                        {w.name}
                      </div>
                      <div className="text-[10px] font-mono-tech uppercase tracking-[0.14em] text-[#7E798A]">
                        {w.id} · {w.weaponClass}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-tech uppercase tracking-[0.16em] text-[#8E8999] shrink-0">
                    {w.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
