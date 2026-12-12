import { CampaignSlide, MenuItem } from '../types';

export function formatCampaignPrice(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:m|azn|₼)?$/i.exec(trimmed);
  if (match) {
    return `${match[1].replace(',', '.')}₼`;
  }
  return trimmed;
}

export function parseCampaignPriceNumber(raw?: string): number | null {
  if (!raw) return null;
  const match = /(\d+(?:[.,]\d+)?)/.exec(raw.trim());
  if (!match) return null;
  const parsed = Number.parseFloat(match[1].replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : null;
}

export function campaignToMenuItem(
  camp: CampaignSlide,
  linkedDish?: MenuItem
): MenuItem {
  const campaignPrice = parseCampaignPriceNumber(camp.highlightValue);
  const price = campaignPrice ?? linkedDish?.price ?? 0;
  const oldPrice =
    parseCampaignPriceNumber(camp.highlightSuffix) ?? linkedDish?.originalPrice;

  return {
    id: linkedDish ? `${linkedDish.id}__camp_${camp.id}` : `camp_${camp.id}`,
    name: camp.title,
    subtitle: camp.kicker || linkedDish?.subtitle,
    description: camp.highlightTop || linkedDish?.description || camp.ctaLabel,
    price,
    originalPrice: oldPrice && oldPrice > price ? oldPrice : undefined,
    category: linkedDish?.category ?? 'setler',
    image: camp.image || linkedDish?.image,
    tag: camp.kicker || 'Kampaniya',
    isSet: true,
    isPopular: true,
    prepMinutes: linkedDish?.prepMinutes,
    optionGroups: linkedDish?.optionGroups,
  };
}
