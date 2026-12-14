import React from 'react';
import { Plus, ShoppingCart, Star } from 'lucide-react';
import { campaignToMenuItem, formatCampaignPrice } from '../lib/campaignItem';
import { CampaignSlide, MenuItem } from '../types';
import { DishVisual } from './DishVisual';
import { QuickSectionNav } from './QuickSectionNav';

interface OffersViewProps {
  campaigns: CampaignSlide[];
  menuItems: MenuItem[];
  setsCount: number;
  menusCount: number;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onSelectDish: (item: MenuItem) => void;
  onAddToCart: (item: MenuItem, quantity: number, sourceEl?: HTMLElement | null) => void;
  onOpenSets: () => void;
  onOpenMenus: () => void;
}

export const OffersView: React.FC<OffersViewProps> = ({
  campaigns,
  menuItems,
  setsCount,
  menusCount,
  cartCount,
  cartTotal,
  onOpenCart,
  onSelectDish,
  onAddToCart,
  onOpenSets,
  onOpenMenus,
}) => {
  return (
    <main className={`relative z-10 px-3 pt-3 space-y-4 ${cartCount > 0 ? 'pb-36' : 'pb-20'}`}>
      <QuickSectionNav
        active="campaigns"
        campaignsCount={campaigns.length}
        setsCount={setsCount}
        menusCount={menusCount}
        onOpenCampaigns={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenSets={onOpenSets}
        onOpenMenus={onOpenMenus}
      />

      <h1 className="font-display text-3xl font-bold tracking-tight text-[#F7F2E8]">
        Kampaniya<span className="text-[#D4AF66]">lar</span>
      </h1>

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4AF66]/20 bg-[#15120F]/70 p-5 text-center">
          <p className="text-xs text-[#9F978A]">Hələ aktiv kampaniya yoxdur</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {campaigns.map((camp) => {
            const linkedDish = menuItems.find((m) => m.id === camp.linkedItemId);
            const badgeLabel = camp.kicker?.trim() || 'KAMPANİYA';
            const descriptionText =
              camp.highlightTop?.trim() || linkedDish?.description?.trim() || camp.ctaLabel;
            const newPriceLabel = formatCampaignPrice(camp.highlightValue);
            const oldPriceLabel =
              formatCampaignPrice(camp.highlightSuffix) ||
              (linkedDish ? `${linkedDish.price.toFixed(2)}₼` : '');
            const cartCampaignItem = campaignToMenuItem(camp, linkedDish);

            return (
              <article
                key={camp.id}
                className="group flex flex-col overflow-hidden rounded-[14px] border border-[#D4AF66]/30 bg-[#14110D] shadow-[0_8px_20px_rgba(0,0,0,0.52)] transition-colors hover:border-[#D4AF66]/65"
              >
                <button
                  type="button"
                  onClick={() => onSelectDish(cartCampaignItem)}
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
                    <div className="h-full w-full bg-[#19140E]" />
                  )}

                  <span className="absolute left-1 top-1 z-20 max-w-[calc(100%-8px)] truncate rounded-full bg-gradient-to-r from-[#F4D88F] to-[#D19F43] px-1.5 py-[2px] font-sans text-[7.5px] font-extrabold uppercase tracking-wide text-[#141009] shadow-sm">
                    {badgeLabel}
                  </span>
                </button>

                <div className="flex flex-1 flex-col justify-between p-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectDish(cartCampaignItem)}
                      className="w-full text-left"
                    >
                      <h2 className="font-sans text-[13px] font-bold leading-[1.15] tracking-tight text-[#F7F2E8] line-clamp-2">
                        {camp.title}
                      </h2>
                    </button>
                    <p className="mt-1 font-sans text-[11px] leading-[1.25] text-[#A89F92] line-clamp-2">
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
                          <span className="line-through text-[#8E867B] mr-1">{oldPriceLabel}</span>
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
