import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingCart, X } from 'lucide-react';
import { MENU_CATEGORIES } from '../lib/categories';
import { playStepSound, playTapSound } from '../lib/feedback';
import { MenuCategoryId, MenuItem } from '../types';
import { DishVisual } from './DishVisual';
import { QuickSectionNav } from './QuickSectionNav';

interface MenuViewProps {
  menuItems: MenuItem[];
  campaignsCount: number;
  setsCount: number;
  isAdmin: boolean;
  initialCategory?: MenuCategoryId;
  onAddToCart: (item: MenuItem, quantity: number, sourceEl?: HTMLElement | null) => void;
  onSelectDish: (item: MenuItem) => void;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onOpenOffers: () => void;
  onOpenSets: () => void;
  onOpenAdmin: () => void;
}

export const MenuView: React.FC<MenuViewProps> = ({
  menuItems,
  campaignsCount,
  setsCount,
  isAdmin,
  initialCategory = 'hamisi',
  onAddToCart,
  onSelectDish,
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenOffers,
  onOpenSets,
  onOpenAdmin,
}) => {
  const [activeCategory, setActiveCategory] = useState<MenuCategoryId>(
    initialCategory === 'setler' ? 'hamisi' : initialCategory
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    setActiveCategory(initialCategory === 'setler' ? 'hamisi' : initialCategory);
  }, [initialCategory]);

  const dishOnlyItems = useMemo(
    () => menuItems.filter((item) => !item.isSet && item.category !== 'setler'),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dishOnlyItems.filter((item) => {
      const matchesCat = activeCategory === 'hamisi' || item.category === activeCategory;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [dishOnlyItems, activeCategory, searchQuery]);

  const getQty = (id: string) => quantities[id] ?? 1;

  const updateQty = (id: string, delta: number) => {
    playStepSound(delta > 0 ? 'up' : 'down');
    setQuantities((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(12, (prev[id] ?? 1) + delta)),
    }));
  };

  const activeCategoryTitle =
    activeCategory === 'hamisi'
      ? 'Bütün Təamlar'
      : MENU_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? 'Menyu';

  return (
    <main className={`relative z-10 px-3 pt-3 ${cartCount > 0 ? 'pb-36' : 'pb-20'}`}>
      <QuickSectionNav
        active="menus"
        campaignsCount={campaignsCount}
        setsCount={setsCount}
        menusCount={dishOnlyItems.length}
        onOpenCampaigns={onOpenOffers}
        onOpenSets={onOpenSets}
        onOpenMenus={() => setActiveCategory('hamisi')}
      />

      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F7F2E8]">
        Meny<span className="text-[#D4AF66]">u</span>
      </h1>

      <div className="relative mt-2.5">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9F978A]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Menyuda axtar..."
          aria-label="Menyuda axtar"
          className="h-9 w-full rounded-full border border-[#D4AF66]/25 bg-[#15120F]/95 pl-9 pr-9 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66]/65 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Axtarışı təmizlə"
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#9F978A] hover:text-[#F7F2E8]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div
        className="no-scrollbar -mx-3 mt-3 flex items-center gap-1.5 overflow-x-auto px-3 pb-1"
        role="tablist"
        aria-label="Menyu kateqoriyaları"
      >
        {MENU_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                playTapSound();
                setActiveCategory(cat.id);
              }}
              className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[11px] font-medium transition-all active:scale-95 ${
                isActive
                  ? 'bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-[#11100E] shadow-sm'
                  : 'border border-[#D4AF66]/20 bg-[#15120F] text-[#C8BFB2] hover:border-[#D4AF66]/45'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 mb-2.5 flex items-center gap-1.5">
        <span className="h-4 w-[2.5px] rounded-full bg-[#D4AF66]" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-[#F7F2E8]">{activeCategoryTitle}</h2>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4AF66]/20 bg-[#15120F]/70 px-4 py-10 text-center">
          <p className="font-display text-xl text-[#F7F2E8]">
            {dishOnlyItems.length === 0 ? 'Menyu hələ boşdur' : 'Nəticə tapılmadı'}
          </p>
          <p className="mt-1 text-xs text-[#9F978A]">
            {dishOnlyItems.length === 0
              ? 'Yaxın zamanda yeni təamlar əlavə olunacaq.'
              : 'Axtarışı və ya kateqoriyanı dəyişin.'}
          </p>
          {dishOnlyItems.length === 0 && isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-3 rounded-full bg-[#D4AF66] px-4 py-1.5 text-xs font-semibold text-[#11100E]"
            >
              Menyuya məhsul əlavə et
            </button>
          ) : dishOnlyItems.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setActiveCategory('hamisi');
                setSearchQuery('');
              }}
              className="mt-3 rounded-full bg-[#D4AF66] px-4 py-1.5 text-xs font-semibold text-[#11100E]"
            >
              Hamısını göstər
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const qty = getQty(item.id);
            return (
              <article
                key={item.id}
                className="flex items-stretch gap-3 rounded-2xl border border-[#D4AF66]/20 bg-[#15120F] p-2.5 transition-colors hover:border-[#D4AF66]/45"
              >
                <button
                  type="button"
                  onClick={() => onSelectDish(item)}
                  className="relative w-[88px] aspect-[4/3] shrink-0 overflow-hidden rounded-xl text-left"
                >
                  <DishVisual item={item} className="h-full w-full" />
                </button>

                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectDish(item)}
                      className="flex w-full items-center gap-1.5 text-left"
                    >
                      <h3 className="truncate text-xs font-semibold text-[#F7F2E8]">{item.name}</h3>
                      {item.tag && (
                        <span className="shrink-0 rounded-full border border-[#D4AF66]/40 bg-[#D4AF66]/15 px-1.5 py-[1px] text-[8.5px] font-semibold text-[#E4C27A]">
                          {item.tag}
                        </span>
                      )}
                    </button>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#9F978A] line-clamp-2">
                      {item.description || item.subtitle}
                    </p>
                  </div>

                  <div className="mt-1 flex items-baseline gap-1.5">
                    <p className="text-xs font-bold text-[#E4C27A]">{item.price.toFixed(2)}₼</p>
                    {item.originalPrice && item.originalPrice > item.price && (
                      <span className="text-[10px] text-[#7D756A] line-through">
                        {item.originalPrice.toFixed(2)}₼
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end justify-between py-0.5">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, -1)}
                      aria-label={`${item.name} sayını azalt`}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-[#D4AF66]/25 bg-[#1D1914] text-[#D8CFC2] hover:border-[#D4AF66]/60"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-4 text-center text-[11px] font-semibold text-[#F7F2E8]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      aria-label={`${item.name} sayını artır`}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-[#D4AF66]/25 bg-[#1D1914] text-[#D8CFC2] hover:border-[#D4AF66]/60"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      const cardEl = e.currentTarget.closest('article');
                      const visualEl = cardEl?.querySelector('button');
                      onAddToCart(item, qty, visualEl ?? e.currentTarget);
                      setQuantities((prev) => ({ ...prev, [item.id]: 1 }));
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] px-2.5 text-[10px] font-semibold text-[#12110F] whitespace-nowrap active:scale-90 transition-transform"
                  >
                    <ShoppingCart className="h-3 w-3" />
                    <span>Sifariş et</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {cartCount > 0 && (
        <div className="pointer-events-none fixed bottom-[64px] left-1/2 z-20 w-full max-w-[460px] -translate-x-1/2 px-3">
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[#D4AF66]/35 bg-[#171411]/95 px-3.5 py-2 backdrop-blur-xl shadow-xl">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[#9F978A]">Səbət:</span>
              <span className="font-semibold text-[#F7F2E8]">{cartCount} məhsul</span>
              <span className="text-[#D4AF66]">·</span>
              <span className="font-bold text-[#E4C27A]">{cartTotal.toFixed(2)}₼</span>
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              className="rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] px-3.5 py-1.5 text-[11px] font-semibold text-[#11100E]"
            >
              Sifarişə keç
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
