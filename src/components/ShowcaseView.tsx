import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Crown,
  ExternalLink,
  Flame,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { campaignToMenuItem, formatCampaignPrice } from '../lib/campaignItem';
import { MENU_CATEGORIES } from '../lib/categories';
import { playTapSound } from '../lib/feedback';
import { extractSetGroups, getSetGroupName } from '../lib/setGroups';
import { DEFAULT_SITE_SETTINGS } from '../lib/siteSettings';
import { CampaignSlide, MenuCategoryId, MenuItem, SiteSettings } from '../types';
import { DishVisual } from './DishVisual';
import { QuickSectionNav } from './QuickSectionNav';
import { SetGroupSelector } from './SetGroupSelector';

interface ShowcaseViewProps {
  campaigns: CampaignSlide[];
  menuItems: MenuItem[];
  siteSettings?: SiteSettings;
  isAdmin: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onAddToCart: (item: MenuItem, quantity: number, sourceEl?: HTMLElement | null) => void;
  onSelectDish: (item: MenuItem) => void;
  onOpenMenuCategory: (category: MenuCategoryId) => void;
  onOpenSets: () => void;
  onOpenOffers: () => void;
  onOpenAdmin: () => void;
}

const SilkWavesBackdrop: React.FC<{ idPrefix: string }> = ({ idPrefix }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 420 200"
    preserveAspectRatio="none"
    className="pointer-events-none absolute inset-0 h-full w-full"
  >
    <defs>
      <linearGradient id={`${idPrefix}-gold-line`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F5DC97" stopOpacity="0" />
        <stop offset="45%" stopColor="#E4C27A" stopOpacity="0.6" />
        <stop offset="80%" stopColor="#F7E4B0" stopOpacity="0.85" />
        <stop offset="100%" stopColor="#9C7029" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-silk-fold`} x1="20%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1B1610" stopOpacity="0" />
        <stop offset="55%" stopColor="#261E13" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#080706" stopOpacity="0.9" />
      </linearGradient>
    </defs>

    <path
      d="M 160 -20 C 240 40, 290 120, 440 165 L 440 220 L 110 220 C 170 140, 200 60, 160 -20 Z"
      fill={`url(#${idPrefix}-silk-fold)`}
    />
    <path
      d="M 240 -20 C 310 55, 350 110, 440 125 L 440 -20 Z"
      fill={`url(#${idPrefix}-silk-fold)`}
      opacity="0.65"
    />

    <path
      d="M 225 -10 C 295 48, 340 132, 435 170"
      stroke={`url(#${idPrefix}-gold-line)`}
      strokeWidth="1.25"
      fill="none"
    />
    <path
      d="M 255 -15 C 325 45, 360 115, 430 148"
      stroke={`url(#${idPrefix}-gold-line)`}
      strokeWidth="0.7"
      strokeOpacity="0.55"
      fill="none"
    />
    <path
      d="M -20 155 C 95 198, 250 198, 435 128"
      stroke={`url(#${idPrefix}-gold-line)`}
      strokeWidth="0.9"
      strokeOpacity="0.45"
      fill="none"
    />
  </svg>
);

const ArefAdSegment: React.FC<{ settings: SiteSettings }> = ({ settings }) => (
  <div className="flex shrink-0 items-center justify-between gap-3 px-3 min-w-[370px]">
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="font-sans text-[14px] font-extrabold tracking-[0.2em] text-[#F7F2E8] whitespace-nowrap">
          {settings.adBrand}
        </span>
        <span className="text-[10px] font-semibold tracking-[0.18em] text-[#D8CFC2] whitespace-nowrap">
          {settings.adSubBrand}
        </span>
        <span className="rounded border border-[#D4AF66]/50 bg-[#0B0907]/80 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-[#E4C27A] backdrop-blur-sm">
          {settings.adBadge}
        </span>
      </div>

      <p className="mt-0.5 text-[11.5px] font-medium text-[#F5EFE6] whitespace-nowrap">
        {settings.adSubtitle}
      </p>
    </div>

    <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[#D4AF66]/65 bg-[#0B0908]/85 px-2.5 text-[11px] font-semibold text-[#F5EFE6] shadow-[0_0_12px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors group-hover:bg-[#D4AF66] group-hover:text-[#11100E] whitespace-nowrap">
      <span>{settings.adCtaLabel}</span>
      <ExternalLink className="h-3 w-3 text-[#E4C27A] group-hover:text-[#11100E]" />
    </span>
  </div>
);

export const ShowcaseView: React.FC<ShowcaseViewProps> = ({
  campaigns,
  menuItems,
  siteSettings = DEFAULT_SITE_SETTINGS,
  isAdmin,
  searchInputRef,
  onAddToCart,
  onSelectDish,
  onOpenMenuCategory,
  onOpenSets,
  onOpenOffers,
  onOpenAdmin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyDeals, setOnlyDeals] = useState(false);
  const [selectedSetGroup, setSelectedSetGroup] = useState<string>('hamisi');
  const localSearchRef = useRef<HTMLInputElement | null>(null);

  const effectiveSearchRef = searchInputRef ?? localSearchRef;

  const allSets = useMemo(
    () => menuItems.filter((item) => item.isSet || item.category === 'setler'),
    [menuItems]
  );

  const setsCount = allSets.length;

  const dishesCount = useMemo(
    () => menuItems.filter((item) => !item.isSet && item.category !== 'setler').length,
    [menuItems]
  );

  const dishCategories = useMemo(
    () => MENU_CATEGORIES.filter((c) => c.id !== 'hamisi' && c.id !== 'setler'),
    []
  );

  const setGroups = useMemo(() => extractSetGroups(allSets), [allSets]);

  const popularSets = useMemo(() => {
    const sets = menuItems.filter((item) => item.isSet || item.isPopular);
    if (selectedSetGroup !== 'hamisi') {
      return sets.filter((s) => getSetGroupName(s) === selectedSetGroup);
    }
    const prioritized = sets.filter((s) => s.isPopular);
    return prioritized.length > 0 ? prioritized : sets;
  }, [menuItems, selectedSetGroup]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q && !onlyDeals) return [];
    return menuItems
      .filter((item) => {
        const matchesQuery =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q));
        const matchesDeals = !onlyDeals || Boolean(item.originalPrice || item.isSet);
        return matchesQuery && matchesDeals;
      })
      .slice(0, 5);
  }, [menuItems, searchQuery, onlyDeals]);

  const renderBadgeIcon = (type?: MenuItem['badgeType']) => {
    if (type === 'bestseller') return <Crown className="h-2.5 w-2.5 text-[#141009]" />;
    if (type === 'new') return <Flame className="h-2.5 w-2.5 text-[#141009]" />;
    return <Star className="h-2.5 w-2.5 text-[#141009] fill-[#141009]" />;
  };

  return (
    <main className="relative z-10 px-3 pt-2.5 pb-20 space-y-3">
      {/* 1. TOP POSITION: COMPACT ANIMATED RIGHTWARD LOOPING AD BANNER */}
      {siteSettings.adEnabled && (
        <section aria-label="Reklam">
          <a
            href={siteSettings.adUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => playTapSound()}
            className="group relative block overflow-hidden rounded-[14px] border border-[#D4AF66]/40 bg-[#060607] py-2 shadow-[0_10px_24px_rgba(0,0,0,0.62)] transition-all active:scale-[0.99] hover:border-[#D4AF66]/75"
          >
            <img
              src="/assets/aistudio/file_0000000094088210a69e97d4c97891f5_fcb42ca9.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85 transition-transform duration-700 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(6, 5, 5, 0.88) 0%, rgba(8, 7, 7, 0.56) 50%, rgba(6, 5, 5, 0.88) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-4 h-px bg-gradient-to-r from-transparent via-[#F3D892]/60 to-transparent"
            />

            <div className="relative z-10 flex w-max items-center animate-marquee-right group-hover:[animation-play-state:paused]">
              <ArefAdSegment settings={siteSettings} />
              <ArefAdSegment settings={siteSettings} />
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-20 w-4 bg-gradient-to-r from-[#060607] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-20 w-4 bg-gradient-to-l from-[#060607] to-transparent"
            />
          </a>
        </section>
      )}

      {/* 2. COMPACT SEARCH BAR DIRECTLY UNDER THE AD BANNER */}
      <section aria-label="Axtarış">
        <div className="relative flex h-9.5 items-center gap-2 rounded-full border border-[#D4AF66]/35 bg-[#0E0C09]/92 px-3 shadow-[0_4px_16px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(243,216,146,0.14)] backdrop-blur-md focus-within:border-[#D4AF66]/75 transition-colors">
          <Search className="h-4 w-4 shrink-0 text-[#E4C27A]" aria-hidden="true" />
          <input
            ref={effectiveSearchRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={siteSettings.searchPlaceholder}
            aria-label={siteSettings.searchPlaceholder}
            className="h-full flex-1 bg-transparent text-[13px] text-[#F7F2E8] placeholder:text-[#8E867B] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Axtarışı təmizlə"
              className="flex h-5.5 w-5.5 items-center justify-center rounded-full text-[#9F978A] hover:text-[#F7F2E8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setOnlyDeals((prev) => !prev);
            }}
            aria-label="Endirimli və set təamları süz"
            aria-pressed={onlyDeals}
            className={`flex h-7 w-8 shrink-0 items-center justify-center rounded-full transition-all active:scale-90 ${
              onlyDeals
                ? 'bg-[#D4AF66] text-[#11100E] shadow-[0_0_10px_rgba(212,175,102,0.45)]'
                : 'text-[#E4C27A] hover:bg-[#D4AF66]/12'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {(searchQuery.trim() !== '' || onlyDeals) && (
          <div className="mt-1.5 rounded-xl border border-[#D4AF66]/30 bg-[#120F0C] p-2 shadow-2xl">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs font-medium text-[#E4C27A]">
                {onlyDeals && !searchQuery ? 'Endirimli setlər' : 'Nəticələr'} ({searchResults.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setOnlyDeals(false);
                }}
                className="text-xs text-[#9F978A] hover:text-[#F7F2E8]"
              >
                Bağla
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="py-2.5 text-center text-xs text-[#9F978A]">Uyğun məhsul tapılmadı.</p>
            ) : (
              <div className="space-y-1">
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDish(item)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#D4AF66]/12 bg-[#1A1612] p-1.5 text-left hover:border-[#D4AF66]/45"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-12 aspect-[4/3] shrink-0 overflow-hidden rounded-md">
                        <DishVisual item={item} className="h-full w-full" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#F7F2E8]">
                          {item.name}
                        </p>
                        <p className="truncate text-[11px] text-[#9F978A]">{item.description}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[13px] font-bold text-[#E4C27A] tabular-nums">
                      {item.price.toFixed(2)}₼
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2.5 QUICK SECTION SWITCHER (KAMPANİYALAR · SETLƏR · MENYU) */}
      <QuickSectionNav
        campaignsCount={campaigns.length}
        setsCount={setsCount}
        menusCount={dishesCount}
        onOpenCampaigns={onOpenOffers}
        onOpenSets={onOpenSets}
        onOpenMenus={() => onOpenMenuCategory('hamisi')}
      />

      {/* 3. KAMPANYALAR (FULL UNCROPPED IMAGES, DIRECT CART ADD ON +) */}
      <section aria-label="Kampanyalar">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className="h-4 w-[3px] rounded-full bg-[#E4C27A] shadow-[0_0_8px_rgba(228,194,122,0.6)]"
              aria-hidden="true"
            />
            <h2 className="font-sans text-[16px] font-bold tracking-tight text-[#F7F2E8]">
              {siteSettings.campaignsTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenOffers}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E4C27A] hover:text-[#F3D892]"
          >
            <span>Hamısına bax</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#0A0806] px-3 py-4.5 text-center shadow-[0_8px_22px_rgba(0,0,0,0.5)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent via-[#F3D892]/55 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full animate-gold-glow"
              style={{
                background:
                  'radial-gradient(circle, rgba(228, 194, 122, 0.18) 0%, rgba(182, 134, 53, 0.06) 45%, transparent 72%)',
              }}
            />
            <SilkWavesBackdrop idPrefix="campaigns-empty" />

            <p className="relative z-10 font-sans text-[15.5px] font-bold text-[#F7F2E8]">
              Kampaniya yeri <span className="text-[#E4C27A]">boşdur</span>
            </p>
            <p className="relative z-10 mt-0.5 text-[12px] text-[#A89F92]">
              Yaxın zamanda yeni kampaniyalar əlavə olunacaq
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="relative z-10 mt-2.5 inline-flex h-7 items-center gap-1 rounded-full bg-gradient-to-r from-[#E6C77E] to-[#BE9042] px-3 text-[11.5px] font-semibold text-[#110E0A] shadow"
              >
                <Plus className="h-3 w-3" />
                <span>Kampaniya əlavə et</span>
              </button>
            )}
          </div>
        ) : (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto snap-x snap-mandatory pb-0.5">
            {campaigns.map((camp) => {
              const linkedDish = menuItems.find((m) => m.id === camp.linkedItemId);
              const badgeLabel = camp.kicker?.trim() || 'KAMPANİYA';
              const descriptionText =
                camp.highlightTop?.trim() ||
                linkedDish?.description?.trim() ||
                camp.ctaLabel;
              const newPriceLabel = formatCampaignPrice(camp.highlightValue);
              const oldPriceLabel =
                formatCampaignPrice(camp.highlightSuffix) ||
                (linkedDish ? `${linkedDish.price.toFixed(2)}₼` : '');
              const cartCampaignItem = campaignToMenuItem(camp, linkedDish);

              const handleCardOpen = () => {
                if (cartCampaignItem.price > 0) {
                  onSelectDish(cartCampaignItem);
                } else {
                  onOpenOffers();
                }
              };

              return (
                <article
                  key={camp.id}
                  className="group flex w-[calc((100%-12px)/3)] min-w-[114px] shrink-0 snap-start flex-col overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#14110D] shadow-[0_8px_20px_rgba(0,0,0,0.52)] transition-colors hover:border-[#D4AF66]/65"
                >
                  <button
                    type="button"
                    onClick={handleCardOpen}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-[#100D09] text-left"
                  >
                    {camp.image ? (
                      <DishVisual
                        item={{ name: camp.title, image: camp.image, category: 'setler' }}
                        className="h-full w-full"
                      />
                    ) : linkedDish ? (
                      <DishVisual item={linkedDish} className="h-full w-full" />
                    ) : (
                      <div className="relative h-full w-full bg-[#19140E]">
                        <SilkWavesBackdrop idPrefix={`camp-card-${camp.id}`} />
                      </div>
                    )}

                    <span className="absolute left-1 top-1 z-20 max-w-[calc(100%-8px)] truncate rounded-full bg-gradient-to-r from-[#F4D88F] to-[#D19F43] px-1.5 py-[2px] font-sans text-[7.5px] font-extrabold uppercase tracking-wide text-[#141009] shadow-sm">
                      {badgeLabel}
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-2">
                    <div>
                      <button
                        type="button"
                        onClick={handleCardOpen}
                        className="w-full text-left"
                      >
                        <h3 className="font-sans text-[13px] font-bold leading-[1.15] tracking-tight text-[#F7F2E8] line-clamp-2">
                          {camp.title}
                        </h3>
                      </button>

                      <p className="mt-1 font-sans text-[11px] font-normal leading-[1.25] text-[#A89F92] line-clamp-2">
                        {descriptionText}
                      </p>
                    </div>

                    <div className="mt-1.5">
                      <div className="flex items-center gap-1 font-sans text-[10.5px]">
                        <Star
                          className="h-3 w-3 shrink-0 fill-[#E4C27A] text-[#E4C27A]"
                          aria-hidden="true"
                        />
                        {oldPriceLabel ? (
                          <span className="truncate font-medium text-[#D8CFC2]">
                            <span className="line-through text-[#8E867B] mr-1">
                              {oldPriceLabel}
                            </span>
                            <span className="text-[#E4C27A] font-semibold">yox</span>
                          </span>
                        ) : (
                          <span className="truncate font-medium text-[#D8CFC2]">Xüsusi</span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-1">
                        <span className="truncate font-sans text-[15.5px] font-extrabold leading-none tracking-tight text-[#F7F2E8] tabular-nums">
                          {newPriceLabel}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            const cardEl = e.currentTarget.closest('article');
                            const visualEl = cardEl?.querySelector('button');
                            if (cartCampaignItem.price > 0) {
                              onAddToCart(cartCampaignItem, 1, visualEl ?? e.currentTarget);
                            } else {
                              onSelectDish(cartCampaignItem);
                            }
                          }}
                          aria-label={`${camp.title} səbətə əlavə et`}
                          className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F1D58E] to-[#B98B3B] text-[#110E0A] shadow-[0_2px_8px_rgba(212,175,102,0.45)] transition-transform active:scale-90"
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. POPULYAR SETLƏR (EXACT SAME COMPACT CARD LOOK AS KAMPANYALAR) */}
      <section aria-label="Populyar Setlər">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className="h-4 w-[3px] rounded-full bg-[#E4C27A] shadow-[0_0_8px_rgba(228,194,122,0.6)]"
              aria-hidden="true"
            />
            <h2 className="font-sans text-[16px] font-bold tracking-tight text-[#F7F2E8]">
              {siteSettings.popularSetsTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenSets}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E4C27A] hover:text-[#F3D892]"
          >
            <span>Hamısına bax</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {setGroups.length > 0 && (
          <div className="mb-2">
            <SetGroupSelector
              groups={setGroups}
              totalCount={allSets.length}
              selectedGroup={selectedSetGroup}
              onSelectGroup={setSelectedSetGroup}
            />
          </div>
        )}

        {popularSets.length === 0 ? (
          <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#0A0806] px-3 py-4.5 text-center shadow-[0_8px_22px_rgba(0,0,0,0.5)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent via-[#F3D892]/55 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 65% 55% at 50% 45%, rgba(212, 175, 102, 0.08) 0%, transparent 72%)',
              }}
            />
            <SilkWavesBackdrop idPrefix="sets-empty" />

            <svg
              width="24"
              height="20"
              viewBox="0 0 32 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="relative z-10 mb-1.5 drop-shadow-[0_0_10px_rgba(212,175,102,0.4)]"
            >
              <circle cx="16" cy="6.2" r="1.6" fill="#E4C27A" />
              <path
                d="M6.5 18.5C6.5 12.7 10.75 8.5 16 8.5C21.25 8.5 25.5 12.7 25.5 18.5H6.5Z"
                stroke="#E4C27A"
                strokeWidth="1.5"
                fill="#D4AF66"
                fillOpacity="0.12"
              />
              <path d="M3.5 21.2H28.5" stroke="#E4C27A" strokeWidth="1.5" strokeLinecap="round" />
            </svg>

            <p className="relative z-10 font-sans text-[15.5px] font-bold text-[#F7F2E8]">
              Hələ set əlavə edilməyib
            </p>
            <p className="relative z-10 mt-0.5 text-[12px] text-[#A89F92]">
              Yaxın zamanda yeni setlər əlavə olunacaq
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="relative z-10 mt-2.5 inline-flex h-7 items-center gap-1 rounded-full bg-gradient-to-r from-[#E6C77E] to-[#BE9042] px-3 text-[11.5px] font-semibold text-[#110E0A] shadow"
              >
                <Plus className="h-3 w-3" />
                <span>Set əlavə et</span>
              </button>
            )}
          </div>
        ) : (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto snap-x snap-mandatory pb-0.5">
            {popularSets.map((setItem) => (
              <article
                key={setItem.id}
                className="group flex w-[calc((100%-12px)/3)] min-w-[114px] shrink-0 snap-start flex-col overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#14110D] shadow-[0_8px_20px_rgba(0,0,0,0.52)] transition-colors hover:border-[#D4AF66]/65"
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
            ))}
          </div>
        )}
      </section>

      {/* 5. MENYU KATEQORİYALARI SÜRƏTLİ KEÇİD */}
      <section aria-label="Menyu kateqoriyaları">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className="h-4 w-[3px] rounded-full bg-[#E4C27A] shadow-[0_0_8px_rgba(228,194,122,0.6)]"
              aria-hidden="true"
            />
            <h2 className="font-sans text-[16px] font-bold tracking-tight text-[#F7F2E8]">
              Menyu
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onOpenMenuCategory('hamisi')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E4C27A] hover:text-[#F3D892]"
          >
            <span>Hamısına bax</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {dishCategories.map((cat) => {
            const count = menuItems.filter((m) => m.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onOpenMenuCategory(cat.id)}
                className="flex flex-col items-start justify-between rounded-[12px] border border-[#D4AF66]/25 bg-[#14110D] px-2.5 py-2 text-left transition-colors hover:border-[#D4AF66]/65 active:scale-[0.98]"
              >
                <span className="line-clamp-1 text-[11.5px] font-semibold text-[#F7F2E8]">
                  {cat.label}
                </span>
                <span className="mt-0.5 text-[10px] font-medium text-[#E4C27A]">
                  {count} təam
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
};
