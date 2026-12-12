import { SiteSettings } from '../types';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandTitle: 'Restaurant',
  brandSubtitle: 'WebMenu',
  whatsappNumber: '994771872827',
  adEnabled: true,
  adBrand: 'ΛREF',
  adSubBrand: 'WEB MENU',
  adBadge: 'REKLAM',
  adSubtitle: 'Brendiniz üçün hazırlanmış rəqəmsal təcrübələr · arefwebmenu.vercel.app',
  adCtaLabel: 'Sayta keç',
  adUrl: 'https://arefwebmenu.vercel.app',
  searchPlaceholder: 'Yemək və ya məhsul axtar...',
  campaignsTitle: 'Kampanyalar',
  popularSetsTitle: 'Populyar Setlər',
};

export function formatWhatsappDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (clean.length === 12 && clean.startsWith('994')) {
    const local = `0${clean.slice(3)}`; // 0771872827
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return clean ? `+${clean}` : '077 187 28 27';
}
