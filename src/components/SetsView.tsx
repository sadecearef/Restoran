import React, { useMemo, useState } from 'react';
import { Crown, Flame, Plus, Search, ShoppingCart, Star, X } from 'lucide-react';
import { playTapSound } from '../lib/feedback';
import { extractSetGroups, getSetGroupName } from '../lib/setGroups';
import { MenuItem } from '../types';
import { DishVisual } from './DishVisual';
import { QuickSectionNav } from './QuickSectionNav';
import { SetGroupSelector } from './SetGroupSelector';

interface SetsViewProps {
  sets: MenuItem[];
  campaignsCount: number;
  menusCount: number;
  isAdmin: boolean;
  onAddToCart: (item: MenuItem, quantity: number, sourceEl?: HTMLElement | null) => void;
  onSelectDish: (item: MenuItem) => void;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onOpenCampaigns: () => void;
  onOpenMenus: () => void;
  onOpenAdmin: () => void;
}

export const SetsView: React.FC<SetsViewProps> = ({
  sets,
  campaignsCount,
  menusCount,
  isAdmin,
  onAddToCart,
  onSelectDish,
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenCampaigns,
  onOpenMenus,
  onOpenAdmin,
}) => {
  const [selectedSetGroup, setSelectedSetGroup] = useState<string>('hamisi');
  const [searchQuery, setSearchQuery] = useState('');

  const setGroups = useMemo(() => extractSetGroups(sets), [sets]);

  const filteredSets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sets.filter((item) => {
      const matchesGroup =
        selectedSetGroup === 'hamisi' || getSetGroupName(item) === selectedSetGroup;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q));
      return matchesGroup && matchesSearch;
    });
  }, [sets, selectedSetGroup, searchQuery]);

  const renderBadgeIcon = (type?: MenuItem['badgeType']) => {
    if (type === 'bestseller') return <Crown className="h-2.5 w-2.5 text-[#141009]" />;
    if (type === 'new') return <Flame className="h-2.5 w-2.5 text-[#141009]" />;
    return <Star className="h-2.5 w-2.5 text-[#141009] fill-[#141009]" />;
  };

  const renderSetCard = (setItem: MenuItem) => (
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
            <h4 className="font-sans text-[13px] font-bold leading-[1.15] tracking-tight text-[#F7F2E8] line-clamp-2">
              {setItem.name}
            </h4>
          </button>

          {setItem.description && (
            <p className="mt-1 font-sans text-[11px] leading-[1.25] text-[#A89F92] line-clamp-2">
              {setItem.description}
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
              <span className="truncate font-medium text-[#D8CFC2]">
                {getSetGroupName(setItem)}
              </span>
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
  );

  return (
    <main className={`relative z-10 px-3 pt-3 ${cartCount > 0 ? 'pb-36' : 'pb-20'}`}>
      <QuickSectionNav
        active="sets"
        campaignsCount={campaignsCount}
        setsCount={sets.length}
        menusCount={menusCount}
        onOpenCampaigns={onOpenCampaigns}
        onOpenSets={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenMenus={onOpenMenus}
      />

      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F7F2E8]">
        Set<span className="text-[#D4AF66]">lər</span>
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
          placeholder="Setlərdə axtar..."
          aria-label="Setlərdə axtar"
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

      {setGroups.length > 0 && (
        <div className="mt-3">
          <SetGroupSelector
            groups={setGroups}
            totalCount={sets.length}
            selectedGroup={selectedSetGroup}
            onSelectGroup={setSelectedSetGroup}
          />
        </div>
      )}

      <div className="mt-4 mb-2.5 flex items-center gap-1.5">
        <span className="h-4 w-[2.5px] rounded-full bg-[#D4AF66]" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-[#F7F2E8]">
          {selectedSetGroup === 'hamisi' ? 'Bütün Set Seçimləri' : selectedSetGroup}
        </h2>
      </div>

      {filteredSets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4AF66]/20 bg-[#15120F]/70 px-4 py-10 text-center">
          <p className="font-display text-xl text-[#F7F2E8]">
            {sets.length === 0 ? 'Setlər hələ boşdur' : 'Nəticə tapılmadı'}
          </p>
          <p className="mt-1 text-xs text-[#9F978A]">
            {sets.length === 0
              ? 'Yaxın zamanda yeni setlər əlavə olunacaq.'
              : 'Axtarışı və ya set seçimini dəyişin.'}
          </p>
          {sets.length === 0 && isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-3 rounded-full bg-[#D4AF66] px-4 py-1.5 text-xs font-semibold text-[#11100E]"
            >
              Set əlavə et
            </button>
          ) : sets.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setSelectedSetGroup('hamisi');
                setSearchQuery('');
              }}
              className="mt-3 rounded-full bg-[#D4AF66] px-4 py-1.5 text-xs font-semibold text-[#11100E]"
            >
              Hamısını göstər
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {(selectedSetGroup === 'hamisi'
            ? setGroups
                .map((g) => ({
                  groupName: g.name,
                  items: filteredSets.filter((item) => getSetGroupName(item) === g.name),
                }))
                .filter((section) => section.items.length > 0)
            : [{ groupName: selectedSetGroup, items: filteredSets }]
          ).map((section) => (
            <div key={section.groupName} className="space-y-2">
              {selectedSetGroup === 'hamisi' && (
                <div className="flex items-center justify-between border-b border-[#D4AF66]/15 pb-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#E4C27A]">
                    {section.groupName}
                  </h3>
                  <span className="font-mono text-[10px] font-semibold text-[#9F978A]">
                    {section.items.length} set
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {section.items.map(renderSetCard)}
              </div>
            </div>
          ))}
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
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] px-3.5 py-1.5 text-[11px] font-semibold text-[#11100E]"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Sifarişə keç</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
