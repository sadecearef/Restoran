import React, { useState } from 'react';
import { ClipboardList, Flame, Home, Layers, LayoutGrid, Menu, Search, ShieldCheck, ShoppingCart, X } from 'lucide-react';
import { playTapSound } from '../lib/feedback';
import { MainTab } from '../types';

interface TopBarProps {
  cartCount: number;
  cartBounceKey: number;
  cartButtonRef: React.RefObject<HTMLButtonElement | null>;
  brandTitle?: string;
  brandSubtitle?: string;
  isAdminViewActive: boolean;
  isAnyAdminLoggedIn: boolean;
  onGoHome: () => void;
  onSelectTab: (tab: MainTab) => void;
  onOpenAdmin: () => void;
  onFocusSearch: () => void;
  onOpenCart: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  cartCount,
  cartBounceKey,
  cartButtonRef,
  brandTitle = 'Restaurant',
  brandSubtitle = 'WebMenu',
  isAdminViewActive,
  isAnyAdminLoggedIn,
  onGoHome,
  onSelectTab,
  onOpenAdmin,
  onFocusSearch,
  onOpenCart,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems: { id: MainTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Əsas səhifə', Icon: Home },
    { id: 'offers', label: 'Kampaniyalar', Icon: Flame },
    { id: 'sets', label: 'Setlər', Icon: Layers },
    { id: 'menu', label: 'Menyu', Icon: LayoutGrid },
    { id: 'orders', label: 'Sifarişlər', Icon: ClipboardList },
    { id: 'account', label: 'Admin & Qurucu Paneli', Icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#D4AF66]/25 bg-[#080706]/92 backdrop-blur-xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#F2D68B]/45 to-transparent"
      />

      <div className="mx-auto flex h-14 max-w-[460px] items-center justify-between gap-2 px-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setMenuOpen((prev) => !prev);
            }}
            aria-label="Naviqasiya menyusunu aç"
            aria-expanded={menuOpen}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#D4AF66] transition-transform active:scale-90 hover:bg-[#D4AF66]/10"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onGoHome();
            }}
            className="group flex items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-[#D4AF66] rounded-lg shrink-0 active:scale-[0.97] transition-transform"
          >
            <svg
              width="28"
              height="24"
              viewBox="0 0 32 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0 drop-shadow-[0_0_8px_rgba(212,175,102,0.35)] transition-transform duration-200 group-hover:scale-105"
            >
              <circle cx="16" cy="6.2" r="1.6" fill="#E4C27A" />
              <path
                d="M6.5 18.5C6.5 12.7 10.75 8.5 16 8.5C21.25 8.5 25.5 12.7 25.5 18.5H6.5Z"
                stroke="#E4C27A"
                strokeWidth="1.5"
                fill="#D4AF66"
                fillOpacity="0.14"
              />
              <path d="M3.5 21.2H28.5" stroke="#E4C27A" strokeWidth="1.5" strokeLinecap="round" />
            </svg>

            <span className="h-6 w-px bg-[#D4AF66]/40" aria-hidden="true" />

            <span className="flex flex-col leading-[1.06]">
              <span className="font-display text-[13.5px] font-semibold tracking-wide text-[#F7F2E8]">
                {brandTitle || 'Restaurant'}
              </span>
              <span className="font-display text-[13px] font-medium tracking-wide text-[#D8CBB4]">
                {brandSubtitle || 'WebMenu'}
              </span>
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenAdmin();
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[10.5px] font-bold tracking-wider transition-all active:scale-95 shadow-[0_2px_14px_rgba(212,175,102,0.28)] ${
              isAdminViewActive || isAnyAdminLoggedIn
                ? 'bg-gradient-to-r from-[#F1D58E] via-[#D8B262] to-[#B78B3B] text-[#110E0A] ring-1 ring-[#F7E5B4]/50'
                : 'bg-gradient-to-r from-[#E6C77E] via-[#CFA758] to-[#AF8436] text-[#110E0A] hover:brightness-105'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 stroke-[2.2]" />
            <span>ADMİN</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onFocusSearch();
            }}
            aria-label="Axtarış"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#D4AF66]/35 bg-[#120F0B]/95 text-[#F7F2E8] shadow-[inset_0_1px_0_rgba(242,214,139,0.16)] transition-all active:scale-90 hover:border-[#D4AF66]/80 hover:text-[#E4C27A]"
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            ref={cartButtonRef}
            key={cartBounceKey}
            type="button"
            onClick={() => {
              playTapSound();
              setMenuOpen(false);
              onOpenCart();
            }}
            aria-label={`Səbəti aç (${cartCount} məhsul)`}
            className={`relative flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#D4AF66]/35 bg-[#120F0B]/95 text-[#F7F2E8] shadow-[inset_0_1px_0_rgba(242,214,139,0.16)] transition-colors active:scale-90 hover:border-[#D4AF66]/80 hover:text-[#E4C27A] ${
              cartBounceKey > 0 ? 'animate-cart-bounce' : ''
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gradient-to-br from-[#F3D892] to-[#C49642] px-1 font-mono text-[9px] font-bold tabular-nums text-[#110E0A] shadow-[0_0_8px_rgba(212,175,102,0.55)]">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="animate-tab-enter border-t border-[#D4AF66]/20 bg-[#0D0B09]/98 backdrop-blur-xl">
          <div className="mx-auto max-w-[460px] px-3 py-2 space-y-1">
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSelectTab(id);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#E6DEC8] transition-colors active:scale-[0.98] hover:bg-[#D4AF66]/12 hover:text-[#F2D68B]"
              >
                <Icon className="h-4 w-4 text-[#D4AF66]" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
};
