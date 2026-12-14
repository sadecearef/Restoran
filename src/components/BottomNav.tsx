import React from 'react';
import { ClipboardList, Flame, Home, Layers, LayoutGrid } from 'lucide-react';
import { MainTab } from '../types';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  ordersBadge?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  ordersBadge = 0,
}) => {
  const tabs: { id: MainTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Əsas', Icon: Home },
    { id: 'offers', label: 'Kampaniya', Icon: Flame },
    { id: 'sets', label: 'Setlər', Icon: Layers },
    { id: 'menu', label: 'Menyu', Icon: LayoutGrid },
    { id: 'orders', label: 'Sifariş', Icon: ClipboardList },
  ];

  return (
    <nav
      aria-label="Alt naviqasiya"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D4AF66]/28 bg-[#0B0907]/95 backdrop-blur-xl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F2D68B]/45 to-transparent"
      />
      <div className="mx-auto grid h-15 max-w-[460px] grid-cols-5 items-center px-1">
        {tabs.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-full flex-col items-center justify-center gap-1 overflow-hidden transition-colors focus-visible:outline-2 focus-visible:outline-[#D4AF66] ${
                isActive ? 'text-[#F1D58E]' : 'text-[#8E867B] hover:text-[#D8CFC2]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 80% 70% at 50% 100%, rgba(228, 194, 122, 0.28) 0%, rgba(212, 175, 102, 0.08) 52%, transparent 80%)',
                  }}
                />
              )}

              <div
                key={isActive ? `${id}-active` : `${id}-idle`}
                className={`relative z-10 transition-transform group-active:scale-90 ${
                  isActive ? 'animate-icon-pop' : ''
                }`}
              >
                <Icon className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2.2]' : 'stroke-[1.7]'}`} />
                {id === 'orders' && ordersBadge > 0 && (
                  <span className="absolute -right-2.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gradient-to-br from-[#F3D892] to-[#C49642] px-1 font-mono text-[8.5px] font-bold text-[#110E0A] shadow-[0_0_8px_rgba(212,175,102,0.6)]">
                    {ordersBadge}
                  </span>
                )}
              </div>

              <span
                className={`relative z-10 text-[9.5px] leading-none whitespace-nowrap transition-transform ${
                  isActive ? 'font-semibold scale-[1.03]' : 'font-normal'
                }`}
              >
                {label}
              </span>

              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 z-10 h-[2.5px] w-10 rounded-full bg-gradient-to-r from-transparent via-[#F5DC97] to-transparent shadow-[0_0_14px_rgba(245,220,151,0.95)]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
