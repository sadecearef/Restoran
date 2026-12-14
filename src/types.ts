export type MenuCategoryId =
  | 'hamisi'
  | 'toyuq-doneri'
  | 'et-doneri'
  | 'sorbalar'
  | 'ana-yemekler'
  | 'qarnirler'
  | 'serin-ickiler'
  | 'setler';

export interface CategoryMeta {
  id: MenuCategoryId;
  label: string;
}

export interface DishOptionGroup {
  name: string;
  choices: string[];
}

export interface MenuItem {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: Exclude<MenuCategoryId, 'hamisi'>;
  image?: string;
  fallbackSymbol?: 'fries' | 'drink' | 'ayran' | 'tea' | 'salad';
  tag?: string;
  badgeType?: 'bestseller' | 'popular' | 'new';
  isSet: boolean;
  isPopular: boolean;
  prepMinutes?: number;
  optionGroups?: DishOptionGroup[];
}

export interface CampaignSlide {
  id: string;
  kicker?: string;
  title: string;
  highlightTop?: string;
  highlightValue: string;
  highlightSuffix?: string;
  ctaLabel: string;
  image?: string;
  linkedItemId?: string;
}

export interface CartItem {
  cartKey: string;
  item: MenuItem;
  quantity: number;
  selectedOptions?: Record<string, string>;
}

export type PaymentMethod = 'nagd' | 'kart';

export interface GpsCoords {
  lat: number;
  lng: number;
}

export interface PlacedOrder {
  id: string;
  customerName: string;
  address?: string;
  building?: string;
  block?: string;
  floor?: string;
  apartment?: string;
  gps?: GpsCoords;
  paymentMethod: PaymentMethod;
  note?: string;
  modeLabel: string;
  itemsSummary: string;
  total: number;
  whatsappUrl: string;
  createdAtText: string;
}

export type MainTab = 'home' | 'menu' | 'sets' | 'offers' | 'orders' | 'account';

export interface SiteSettings {
  brandTitle: string;
  brandSubtitle: string;
  whatsappNumber: string;
  adEnabled: boolean;
  adBrand: string;
  adSubBrand: string;
  adBadge: string;
  adSubtitle: string;
  adCtaLabel: string;
  adUrl: string;
  searchPlaceholder: string;
  campaignsTitle: string;
  popularSetsTitle: string;
}
