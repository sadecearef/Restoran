import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Check } from 'lucide-react';
import {
  DEFAULT_CAMPAIGNS,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SETS,
} from './lib/defaultStorefront';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedAdmin,
  OperationType,
} from './lib/firebase';
import {
  playAddToCartSound,
  playCartArriveSound,
  playTapSound,
} from './lib/feedback';
import { DEFAULT_SITE_SETTINGS } from './lib/siteSettings';
import {
  CampaignSlide,
  CartItem,
  MainTab,
  MenuCategoryId,
  MenuItem,
  PlacedOrder,
  SiteSettings,
} from './types';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { TopBar } from './components/TopBar';
import { ShowcaseView } from './components/ShowcaseView';
import { MenuView } from './components/MenuView';
import { SetsView } from './components/SetsView';
import { OffersView } from './components/OffersView';
import { OrdersView } from './components/OrdersView';
import { AccountAdminView } from './components/AccountAdminView';
import { BottomNav } from './components/BottomNav';
import { DishDetailModal } from './components/DishDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { FlyToCartLayer, FlyingCartOrb } from './components/FlyToCartLayer';

const CART_STORAGE_KEY = 'rwm_cart_v2';
const ORDERS_STORAGE_KEY = 'rwm_orders_v2';

function mergeStoreAndFirestore<T extends { id: string }>(
  baseItems: T[],
  firestoreItems: T[],
  deletedIds: Set<string>
): T[] {
  const baseIds = new Set(baseItems.map((item) => item.id));
  const fsById = new Map(firestoreItems.map((item) => [item.id, item]));

  const customFromFirestore = firestoreItems.filter(
    (item) => !baseIds.has(item.id) && !deletedIds.has(item.id)
  );

  const mergedBase = baseItems
    .filter((item) => !deletedIds.has(item.id))
    .map((item) => fsById.get(item.id) ?? item);

  return [...customFromFirestore, ...mergedBase];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [menuCategory, setMenuCategory] = useState<MenuCategoryId>('hamisi');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [flyingOrbs, setFlyingOrbs] = useState<FlyingCartOrb[]>([]);
  const [cartBounceKey, setCartBounceKey] = useState(0);
  const homeSearchRef = useRef<HTMLInputElement | null>(null);
  const cartButtonRef = useRef<HTMLButtonElement | null>(null);

  // Google Auth for Founder Panel
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // In-memory Bearer session for Admin Panel
  const [campaignToken, setCampaignToken] = useState<string | null>(null);
  const [campaignUsername, setCampaignUsername] = useState<string | null>(null);

  // Firestore permanent storefront state
  const [firestoreDishes, setFirestoreDishes] = useState<MenuItem[]>([]);
  const [firestoreSets, setFirestoreSets] = useState<MenuItem[]>([]);
  const [firestoreCampaigns, setFirestoreCampaigns] = useState<CampaignSlide[]>([]);
  const [firestoreSettings, setFirestoreSettings] = useState<Partial<SiteSettings> | null>(null);
  const [deletedCatalogIds, setDeletedCatalogIds] = useState<Set<string>>(() => new Set());

  // Server storefront state (with built-in bundled defaults for instant render)
  const [storeDishes, setStoreDishes] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [storeSets, setStoreSets] = useState<MenuItem[]>(DEFAULT_SETS);
  const [storeCampaigns, setStoreCampaigns] = useState<CampaignSlide[]>(DEFAULT_CAMPAIGNS);
  const [storeSettings, setStoreSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [orders, setOrders] = useState<PlacedOrder[]>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as PlacedOrder[]) : [];
    } catch {
      return [];
    }
  });
  const [unreadOrdersCount, setUnreadOrdersCount] = useState(0);

  const isMenuAdmin = isVerifiedAdmin(user);
  const isCampaignAdmin = Boolean(campaignToken);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    void getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          setToastMessage('Google hesabı ilə daxil oldunuz');
        }
      })
      .catch(() => {
        // Ignore stale redirect errors on unrelated loads
      });
    return unsubscribe;
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) return;
      const data = (await res.json()) as {
        campaigns?: CampaignSlide[];
        sets?: MenuItem[];
        menuItems?: MenuItem[];
        settings?: Partial<SiteSettings>;
      };
      if (Array.isArray(data.campaigns)) setStoreCampaigns(data.campaigns);
      if (Array.isArray(data.sets)) setStoreSets(data.sets);
      if (Array.isArray(data.menuItems)) setStoreDishes(data.menuItems);
      if (data.settings) {
        setStoreSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  // Subscribe to permanent Firestore menu_items
  useEffect(() => {
    const q = query(collection(db, 'menu_items'), orderBy('createdAt', 'desc'), limit(120));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: MenuItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            subtitle: data.subtitle ? String(data.subtitle) : undefined,
            description: String(data.description ?? ''),
            price: Number(data.price ?? 0),
            originalPrice:
              typeof data.originalPrice === 'number' ? data.originalPrice : undefined,
            category: data.category,
            image: data.image ? String(data.image) : undefined,
            tag: data.tag ? String(data.tag) : undefined,
            badgeType: data.badgeType,
            isSet: Boolean(data.isSet),
            isPopular: Boolean(data.isPopular),
          };
        });
        setFirestoreDishes(loaded.filter((item) => !item.isSet));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'menu_items');
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to permanent Firestore sets
  useEffect(() => {
    const q = query(collection(db, 'sets'), orderBy('createdAt', 'desc'), limit(120));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: MenuItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            subtitle: data.subtitle ? String(data.subtitle) : undefined,
            description: String(data.description ?? ''),
            price: Number(data.price ?? 0),
            originalPrice:
              typeof data.originalPrice === 'number' ? data.originalPrice : undefined,
            category: 'setler',
            image: data.image ? String(data.image) : undefined,
            tag: data.tag ? String(data.tag) : undefined,
            badgeType: data.badgeType,
            isSet: true,
            isPopular: Boolean(data.isPopular),
          };
        });
        setFirestoreSets(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'sets');
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to permanent Firestore campaigns
  useEffect(() => {
    const q = query(collection(db, 'campaigns'), orderBy('createdAt', 'desc'), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: CampaignSlide[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            kicker: data.kicker ? String(data.kicker) : undefined,
            title: String(data.title ?? ''),
            highlightTop: data.highlightTop ? String(data.highlightTop) : undefined,
            highlightValue: String(data.highlightValue ?? ''),
            highlightSuffix: data.highlightSuffix ? String(data.highlightSuffix) : undefined,
            ctaLabel: String(data.ctaLabel ?? 'İndi sifariş et'),
            image: data.image ? String(data.image) : undefined,
            linkedItemId: data.linkedItemId ? String(data.linkedItemId) : undefined,
          };
        });
        setFirestoreCampaigns(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'campaigns');
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to permanent Firestore site_settings/main
  useEffect(() => {
    const ref = doc(db, 'site_settings', 'main');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setFirestoreSettings(null);
          return;
        }
        const d = snap.data();
        setFirestoreSettings({
          brandTitle: typeof d.brandTitle === 'string' ? d.brandTitle : DEFAULT_SITE_SETTINGS.brandTitle,
          brandSubtitle:
            typeof d.brandSubtitle === 'string' ? d.brandSubtitle : DEFAULT_SITE_SETTINGS.brandSubtitle,
          whatsappNumber:
            typeof d.whatsappNumber === 'string'
              ? d.whatsappNumber
              : DEFAULT_SITE_SETTINGS.whatsappNumber,
          adEnabled: typeof d.adEnabled === 'boolean' ? d.adEnabled : DEFAULT_SITE_SETTINGS.adEnabled,
          adBrand: typeof d.adBrand === 'string' ? d.adBrand : '',
          adSubBrand: typeof d.adSubBrand === 'string' ? d.adSubBrand : '',
          adBadge: typeof d.adBadge === 'string' ? d.adBadge : '',
          adSubtitle: typeof d.adSubtitle === 'string' ? d.adSubtitle : '',
          adCtaLabel: typeof d.adCtaLabel === 'string' ? d.adCtaLabel : '',
          adUrl: typeof d.adUrl === 'string' ? d.adUrl : DEFAULT_SITE_SETTINGS.adUrl,
          searchPlaceholder:
            typeof d.searchPlaceholder === 'string'
              ? d.searchPlaceholder
              : DEFAULT_SITE_SETTINGS.searchPlaceholder,
          campaignsTitle:
            typeof d.campaignsTitle === 'string'
              ? d.campaignsTitle
              : DEFAULT_SITE_SETTINGS.campaignsTitle,
          popularSetsTitle:
            typeof d.popularSetsTitle === 'string'
              ? d.popularSetsTitle
              : DEFAULT_SITE_SETTINGS.popularSetsTitle,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'site_settings/main');
      }
    );
    return unsubscribe;
  }, []);

  // Subscribe to permanent Firestore catalog_state/main (tombstones for deleted seeded items)
  useEffect(() => {
    const ref = doc(db, 'catalog_state', 'main');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setDeletedCatalogIds(new Set());
          return;
        }
        const ids = snap.data().deletedIds;
        if (Array.isArray(ids)) {
          setDeletedCatalogIds(new Set(ids.filter((x): x is string => typeof x === 'string')));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'catalog_state/main');
      }
    );
    return unsubscribe;
  }, []);

  const menuDishes = useMemo(
    () => mergeStoreAndFirestore(storeDishes, firestoreDishes, deletedCatalogIds),
    [storeDishes, firestoreDishes, deletedCatalogIds]
  );

  const sets = useMemo(
    () => mergeStoreAndFirestore(storeSets, firestoreSets, deletedCatalogIds),
    [storeSets, firestoreSets, deletedCatalogIds]
  );

  const campaigns = useMemo(
    () => mergeStoreAndFirestore(storeCampaigns, firestoreCampaigns, deletedCatalogIds),
    [storeCampaigns, firestoreCampaigns, deletedCatalogIds]
  );

  const siteSettings = useMemo<SiteSettings>(
    () => ({
      ...DEFAULT_SITE_SETTINGS,
      ...storeSettings,
      ...(firestoreSettings ?? {}),
    }),
    [storeSettings, firestoreSettings]
  );

  const allMenuItems = useMemo(() => [...sets, ...menuDishes], [sets, menuDishes]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore quota errors
    }
  }, [orders]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const launchFlyToCart = useCallback((item: MenuItem, sourceEl?: HTMLElement | null) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cartEl = cartButtonRef.current;

    if (prefersReducedMotion || !sourceEl || !cartEl) {
      setCartBounceKey((k) => k + 1);
      return;
    }

    const srcRect = sourceEl.getBoundingClientRect();
    const dstRect = cartEl.getBoundingClientRect();
    const orbId = `${item.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const orb: FlyingCartOrb = {
      id: orbId,
      startX: srcRect.left + srcRect.width / 2,
      startY: srcRect.top + srcRect.height / 2,
      endX: dstRect.left + dstRect.width / 2,
      endY: dstRect.top + dstRect.height / 2,
      image: item.image,
      label: item.name,
    };

    setFlyingOrbs((prev) => [...prev, orb]);

    window.setTimeout(() => {
      setFlyingOrbs((prev) => prev.filter((o) => o.id !== orbId));
      setCartBounceKey((k) => k + 1);
      playCartArriveSound();
    }, 510);
  }, []);

  const handleAddToCart = (
    item: MenuItem,
    quantity: number,
    selectedOptions?: Record<string, string>,
    sourceEl?: HTMLElement | null
  ) => {
    const optionKey = selectedOptions
      ? Object.entries(selectedOptions)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}:${v}`)
          .join('|')
      : '';
    const cartKey = `${item.id}__${optionKey}`;

    setCart((prev) => {
      const existingIndex = prev.findIndex((entry) => entry.cartKey === cartKey);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + quantity,
        };
        return updated;
      }
      return [...prev, { cartKey, item, quantity, selectedOptions }];
    });

    playAddToCartSound();
    launchFlyToCart(item, sourceEl);
    setToastMessage(`${item.name} səbətə əlavə olundu`);
  };

  const handleUpdateCartQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.cartKey === cartKey ? { ...entry, quantity: entry.quantity + delta } : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((entry) => entry.cartKey !== cartKey));
  };

  const handleFocusSearch = () => {
    playTapSound();
    if (activeTab !== 'home') {
      setActiveTab('home');
      window.setTimeout(() => homeSearchRef.current?.focus(), 100);
    } else {
      homeSearchRef.current?.focus();
    }
  };

  const handleSelectTab = (tab: MainTab) => {
    playTapSound();
    if (tab === 'menu') {
      setMenuCategory('hamisi');
    }
    if (tab === 'orders') {
      setUnreadOrdersCount(0);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartTotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);

  return (
    <div className="relative min-h-dvh bg-[#080706] text-[#F7F2E8] selection:bg-[#D4AF66]/30">
      <AmbientBackdrop />

      <TopBar
        cartCount={cartCount}
        cartBounceKey={cartBounceKey}
        cartButtonRef={cartButtonRef}
        brandTitle={siteSettings.brandTitle}
        brandSubtitle={siteSettings.brandSubtitle}
        isAdminViewActive={activeTab === 'account'}
        isAnyAdminLoggedIn={isMenuAdmin || isCampaignAdmin}
        onGoHome={() => handleSelectTab('home')}
        onSelectTab={handleSelectTab}
        onOpenAdmin={() => handleSelectTab('account')}
        onFocusSearch={handleFocusSearch}
        onOpenCart={() => setIsCartOpen(true)}
      />

      <div key={activeTab} className="animate-tab-enter relative z-10 mx-auto w-full max-w-[460px]">
        {activeTab === 'home' && (
          <ShowcaseView
            campaigns={campaigns}
            menuItems={allMenuItems}
            siteSettings={siteSettings}
            isAdmin={isMenuAdmin || isCampaignAdmin}
            searchInputRef={homeSearchRef}
            onAddToCart={(item, qty, sourceEl) =>
              handleAddToCart(item, qty, undefined, sourceEl)
            }
            onSelectDish={(item) => {
              playTapSound();
              setSelectedDish(item);
            }}
            onOpenMenuCategory={(cat) => {
              playTapSound();
              if (cat === 'setler') {
                setActiveTab('sets');
              } else {
                setMenuCategory(cat);
                setActiveTab('menu');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenSets={() => handleSelectTab('sets')}
            onOpenOffers={() => handleSelectTab('offers')}
            onOpenAdmin={() => handleSelectTab('account')}
          />
        )}

        {activeTab === 'menu' && (
          <MenuView
            menuItems={menuDishes}
            campaignsCount={campaigns.length}
            setsCount={sets.length}
            isAdmin={isMenuAdmin}
            initialCategory={menuCategory}
            onAddToCart={(item, qty, sourceEl) =>
              handleAddToCart(item, qty, undefined, sourceEl)
            }
            onSelectDish={(item) => {
              playTapSound();
              setSelectedDish(item);
            }}
            cartCount={cartCount}
            cartTotal={cartTotal}
            onOpenCart={() => {
              playTapSound();
              setIsCartOpen(true);
            }}
            onOpenOffers={() => handleSelectTab('offers')}
            onOpenSets={() => handleSelectTab('sets')}
            onOpenAdmin={() => handleSelectTab('account')}
          />
        )}

        {activeTab === 'sets' && (
          <SetsView
            sets={sets}
            campaignsCount={campaigns.length}
            menusCount={menuDishes.length}
            isAdmin={isMenuAdmin || isCampaignAdmin}
            onAddToCart={(item, qty, sourceEl) =>
              handleAddToCart(item, qty, undefined, sourceEl)
            }
            onSelectDish={(item) => {
              playTapSound();
              setSelectedDish(item);
            }}
            cartCount={cartCount}
            cartTotal={cartTotal}
            onOpenCart={() => {
              playTapSound();
              setIsCartOpen(true);
            }}
            onOpenCampaigns={() => handleSelectTab('offers')}
            onOpenMenus={() => handleSelectTab('menu')}
            onOpenAdmin={() => handleSelectTab('account')}
          />
        )}

        {activeTab === 'offers' && (
          <OffersView
            campaigns={campaigns}
            menuItems={allMenuItems}
            setsCount={sets.length}
            menusCount={menuDishes.length}
            cartCount={cartCount}
            cartTotal={cartTotal}
            onOpenCart={() => {
              playTapSound();
              setIsCartOpen(true);
            }}
            onSelectDish={(item) => {
              playTapSound();
              setSelectedDish(item);
            }}
            onAddToCart={(item, qty, sourceEl) =>
              handleAddToCart(item, qty, undefined, sourceEl)
            }
            onOpenSets={() => handleSelectTab('sets')}
            onOpenMenus={() => handleSelectTab('menu')}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            cart={cart}
            orders={orders}
            onOpenCart={() => {
              playTapSound();
              setIsCartOpen(true);
            }}
            onGoMenu={() => handleSelectTab('menu')}
          />
        )}

        {activeTab === 'account' && (
          <AccountAdminView
            user={user}
            authReady={authReady}
            menuDishes={menuDishes}
            sets={sets}
            campaigns={campaigns}
            siteSettings={siteSettings}
            campaignToken={campaignToken}
            campaignUsername={campaignUsername}
            onCampaignAuthChange={(token, username) => {
              setCampaignToken(token);
              setCampaignUsername(username);
            }}
            onRefreshStorefront={refreshStorefront}
            onToast={(msg) => setToastMessage(msg)}
          />
        )}
      </div>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        ordersBadge={unreadOrdersCount}
      />

      <FlyToCartLayer orbs={flyingOrbs} />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-tab-enter pointer-events-none fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D4AF66]/45 bg-[#15120F]/95 px-3.5 py-1.5 text-[11px] font-medium text-[#F7F2E8] shadow-xl backdrop-blur-md whitespace-nowrap"
        >
          <Check className="h-3 w-3 text-[#D4AF66]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <DishDetailModal
        dish={selectedDish}
        onClose={() => setSelectedDish(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        whatsappNumber={siteSettings.whatsappNumber}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onOrderConfirmed={(newOrder) => {
          setOrders((prev) => [newOrder, ...prev.slice(0, 29)]);
          setCart([]);
          if (activeTab !== 'orders') {
            setUnreadOrdersCount((c) => c + 1);
          }
        }}
      />
    </div>
  );
}
