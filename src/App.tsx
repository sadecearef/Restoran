import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Check } from 'lucide-react';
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
import { OffersView } from './components/OffersView';
import { OrdersView } from './components/OrdersView';
import { AccountAdminView } from './components/AccountAdminView';
import { BottomNav } from './components/BottomNav';
import { DishDetailModal } from './components/DishDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { FlyToCartLayer, FlyingCartOrb } from './components/FlyToCartLayer';

const CART_STORAGE_KEY = 'rwm_cart_v2';
const ORDERS_STORAGE_KEY = 'rwm_orders_v2';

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

  // Google Auth for Menu Admin
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // In-memory Bearer session for Campaign & Set Admin
  const [campaignToken, setCampaignToken] = useState<string | null>(null);
  const [campaignUsername, setCampaignUsername] = useState<string | null>(null);

  // Storefront Data: Firestore menu dishes + Server menu dishes, campaigns, sets & settings
  const [firestoreDishes, setFirestoreDishes] = useState<MenuItem[]>([]);
  const [storeDishes, setStoreDishes] = useState<MenuItem[]>([]);
  const [sets, setSets] = useState<MenuItem[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignSlide[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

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
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      setSets(Array.isArray(data.sets) ? data.sets : []);
      setStoreDishes(Array.isArray(data.menuItems) ? data.menuItems : []);
      if (data.settings) {
        setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  // Subscribe to public menu_items in Firestore (Menu Admin dishes)
  useEffect(() => {
    const q = query(collection(db, 'menu_items'), orderBy('createdAt', 'desc'), limit(50));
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

  const menuDishes = useMemo(
    () => [...firestoreDishes, ...storeDishes],
    [firestoreDishes, storeDishes]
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
              setMenuCategory(cat);
              setActiveTab('menu');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenOffers={() => handleSelectTab('offers')}
            onOpenAdmin={() => handleSelectTab('account')}
          />
        )}

        {activeTab === 'menu' && (
          <MenuView
            menuItems={allMenuItems}
            campaignsCount={campaigns.length}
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
            onOpenAdmin={() => handleSelectTab('account')}
          />
        )}

        {activeTab === 'offers' && (
          <OffersView
            campaigns={campaigns}
            menuItems={allMenuItems}
            onSelectDish={(item) => {
              playTapSound();
              setSelectedDish(item);
            }}
            onAddToCart={(item, qty, sourceEl) =>
              handleAddToCart(item, qty, undefined, sourceEl)
            }
            onOpenMenuCategory={(cat) => {
              playTapSound();
              setMenuCategory(cat);
              setActiveTab('menu');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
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
