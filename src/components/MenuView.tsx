import React, { useEffect, useMemo, useState } from 'react';
import { Crown, Flame, Minus, Plus, Search, ShoppingCart, Star, X } from 'lucide-react';
import { MENU_CATEGORIES } from '../lib/categories';
import { playStepSound, playTapSound } from '../lib/feedback';
import { MenuCategoryId, MenuItem } from '../types';
import { DishVisual } from './DishVisual';
import { QuickSectionNav } from './QuickSectionNav';

interface MenuViewProps {
  menuItems: MenuItem[];
  campaignsCount: number;
  isAdmin: boolean;
  initialCategory?: MenuCategoryId;
  onAddToCart: (item: MenuItem, quantity: number, sourceEl?: HTMLElement | null) => void;
  onSelectDish: (item: MenuItem) => void;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onOpenOffers: () => void;
  onOpenAdmin: () => void;
}

export const MenuView: React.FC<MenuViewProps> = ({
  menuItems,
  campaignsCount,
  isAdmin,
  initialCategory = 'hamisi',
  onAddToCart,
  onSelectDish,
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenOffers,
  onOpenAdmin,
}) => {
  const [activeCategory, setActiveCategory] = useState<MenuCategoryId>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === 'hamisi' || item.category === activeCategory;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const getQty = (id: string) => quantities[id] ?? 1;

  const updateQty = (id: string, delta: number) => {
    playStepSound(delta > 0 ? 'up' : 'down');
    setQuantities((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(12, (prev[id] ?? 1) + delta)),
    }));
  };

  const renderBadgeIcon = (type?: MenuItem['badgeType']) => {
    if (type === 'bestseller') return <Crown className="h-2.5 w-2.5 text-[#141009]" />;
    if (type === 'new') return <Flame className="h-2.5 w-2.5 text-[#141009]" />;
    return <Star className="h-2.5 w-2.5 text-[#141009] fill-[#141009]" />;
  };

  const setsCount = useMemo(
    () => menuItems.filter((item) => item.isSet || item.category === 'setler').length,
    [menuItems]
  );

  const dishesCount = useMemo(
    () => menuItems.filter((item) => !item.isSet && item.category !== 'setler').length,
    [menuItems]
  );

  const activeCategoryTitle =
    activeCategory === 'hamisi'
      ? 'Bütün Təamlar'
      : MENU_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? 'Menyu';

  return (
    <main className={`relative z-10 px-3 pt-3 ${cartCount > 0 ? 'pb-36' : 'pb-20'}`}>
      <QuickSectionNav
        active={activeCategory === 'setler' ? 'sets' : 'menus'}
        campaignsCount={campaignsCount}
        setsCount={setsCount}
        menusCount={dishesCount}
        onOpenCampaigns={onOpenOffers}
        onOpenSets={() => setActiveCategory('setler')}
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
            {menuItems.length === 0 ? 'Menyu hələ boşdur' : 'Nəticə tapılmadı'}
          </p>
          <p className="mt-1 text-xs text-[#9F978A]">
            {menuItems.length === 0
              ? 'Yaxın zamanda yeni təamlar və setlər əlavə olunacaq.'
              : 'Axtarışı və ya kateqoriyanı dəyişin.'}
          </p>
          {menuItems.length === 0 && isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-3 rounded-full bg-[#D4AF66] px-4 py-1.5 text-xs font-semibold text-[#11100E]"
            >
              Menyuya məhsul əlavə et
            </button>
          ) : menuItems.length > 0 ? (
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
      ) : activeCategory === 'setler' ? (
        <div className="grid grid-cols-3 gap-1.5">
          {filteredItems.map((setItem) => (
            <article
              key={setItem.id}
              className="group flex flex-col overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#14110D] shadow-[0_8px_20px_rgba(0,0,0,0.52)] transition-colors hover:border-[#D4AF66]/65"
            >
              <button
                type="button"
                onClick={() => onSelectDish(setItem)}
                className="relative aspect-[4/3] w-full overflow-hidden bg-[#100D09] text-left"
              >
                <DishVisual item={setItem} className="h-full w-full" />

                {setItem.tag && (
                  <span className="absolute left-1 top-1 z-20 inline-flex max-w-[calc(100%-8px)] items-center gap-0.5 truncate rounded-full bg-gradient-to-r from-[#F4D88F] to-[#D19F43] px-1.5 py-[2px] font-sans text-[7.5px] font-extrabold uppercase tracking-wide text-[#141009] shadow-sm">
                    {renderBadgeIcon(setItem.badgeType)}
                    <span className="truncate">{setItem.tag}</span>
                  </span>
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between p-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectDish(setItem)}
                    className="w-full text-left"
                  >
                    <h3 className="font-sans text-[13px] font-bold leading-[1.15] tracking-tight text-[#F7F2E8] line-clamp-2">
                      {setItem.name}
                    </h3>
                  </button>

                  {(setItem.description || setItem.subtitle) && (
                    <p className="mt-1 font-sans text-[11px] leading-[1.25] text-[#A89F92] line-clamp-2">
                      {setItem.description || setItem.subtitle}
                    </p>
                  )}
                </div>

                <div className="mt-1.5">
                  {setItem.originalPrice && setItem.originalPrice > setItem.price ? (
                    <div className="flex items-center gap-1 font-sans text-[10.5px]">
                      <Star
                        className="h-3 w-3 shrink-0 fill-[#E4C27A] text-[#E4C27A]"
                        aria-hidden="true"
                      />
                      <span className="line-through text-[#8E867B]">
                        {setItem.originalPrice.toFixed(2)}₼
                      </span>
                      <span className="text-[#E4C27A] font-semibold">yox</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 font-sans text-[10.5px]">
                      <Star
                        className="h-3 w-3 shrink-0 fill-[#E4C27A] text-[#E4C27A]"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-[#D8CFC2]">Set</span>
                    </div>
                  )}

                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="font-sans text-[15.5px] font-extrabold leading-none tracking-tight text-[#F7F2E8] tabular-nums">
                      {setItem.price.toFixed(2)}₼
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        const cardEl = e.currentTarget.closest('article');
                        const visualEl = cardEl?.querySelector('button');
                        onAddToCart(setItem, 1, visualEl ?? e.currentTarget);
                      }}
                      aria-label={`${setItem.name} səbətə əlavə et`}
                      className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F1D58E] to-[#B98B3B] text-[#110E0A] shadow-[0_2px_8px_rgba(212,175,102,0.45)] transition-transform active:scale-90"
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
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
