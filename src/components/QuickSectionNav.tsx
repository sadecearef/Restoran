import React from 'react';
import { Flame, Layers, UtensilsCrossed } from 'lucide-react';
import { playTapSound } from '../lib/feedback';

export type QuickSectionTarget = 'campaigns' | 'sets' | 'menus' | null;

interface QuickSectionNavProps {
  active?: QuickSectionTarget;
  campaignsCount: number;
  setsCount: number;
  menusCount: number;
  onOpenCampaigns: () => void;
  onOpenSets: () => void;
  onOpenMenus: () => void;
}

export const QuickSectionNav: React.FC<QuickSectionNavProps> = ({
  active = null,
  campaignsCount,
  setsCount,
  menusCount,
  onOpenCampaigns,
  onOpenSets,
  onOpenMenus,
}) => {
  const items = [
    {
      id: 'campaigns' as const,
      label: 'Kampaniyalar',
      count: campaignsCount,
      Icon: Flame,
      onClick: onOpenCampaigns,
    },
    {
      id: 'sets' as const,
      label: 'Setlər',
      count: setsCount,
      Icon: Layers,
      onClick: onOpenSets,
    },
    {
      id: 'menus' as const,
      label: 'Menyu',
      count: menusCount,
      Icon: UtensilsCrossed,
      onClick: onOpenMenus,
    },
  ];

  return (
    <nav aria-label="Sürətli keçidlər" className="grid grid-cols-3 gap-2">
      {items.map(({ id, label, count, Icon, onClick }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              playTapSound();
              onClick();
            }}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative flex min-h-[72px] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[10px] border px-2 py-2.5 transition-all active:scale-[0.97] ${
              isActive
                ? 'border-[#F1D58E] bg-gradient-to-b from-[#ECD08A] via-[#DDB868] to-[#BC8E3E] text-[#110E0A] shadow-[0_6px_18px_rgba(212,175,102,0.34)]'
                : 'border-[#D4AF66]/35 bg-gradient-to-b from-[#191510] to-[#110E0B] text-[#F7F2E8] shadow-[0_6px_16px_rgba(0,0,0,0.48)] hover:border-[#D4AF66]/70 hover:from-[#211B14] hover:to-[#15120D]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent ${
                isActive ? 'via-[#FFF3CE]/80' : 'via-[#F2D68B]/45'
              } to-transparent`}
            />

            <div className="flex items-center gap-1.5">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[#110E0A]' : 'text-[#E4C27A]'
                }`}
                aria-hidden="true"
              />
              <span
                className={`rounded px-1.5 py-[1.5px] font-mono text-[10.5px] font-bold leading-none tabular-nums ${
                  isActive
                    ? 'bg-[#110E0A]/16 text-[#110E0A]'
                    : 'bg-[#D4AF66]/16 text-[#E4C27A]'
                }`}
              >
                {count}
              </span>
            </div>

            <span className="text-[13px] font-bold leading-none tracking-tight whitespace-nowrap">
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
