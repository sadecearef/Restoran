import React, { useEffect, useState } from 'react';
import { User, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ChevronRight,
  Edit3,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { fitImageWithAi, isImageAspect4By3, uploadFittedImage } from '../lib/aiImageFit';
import { MENU_CATEGORIES } from '../lib/categories';
import { DEFAULT_CAMPAIGNS, DEFAULT_MENU_ITEMS, DEFAULT_SETS } from '../lib/defaultStorefront';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isVerifiedAdmin,
  OperationType,
} from '../lib/firebase';
import { uploadPermanentImageToFirestore, useResolvedImageSrc } from '../lib/mediaStore';
import { DEFAULT_SITE_SETTINGS } from '../lib/siteSettings';
import { PRESET_SET_GROUPS } from '../lib/setGroups';
import { CampaignSlide, MenuCategoryId, MenuItem, SiteSettings } from '../types';
import { ImageUploadField } from './ImageUploadField';

const CloudThumb: React.FC<{ src: string; alt: string; className: string }> = ({
  src,
  alt,
  className,
}) => {
  const resolved = useResolvedImageSrc(src);
  if (!resolved) {
    return <div className={`${className} bg-[#0E0C0A] animate-pulse`} aria-hidden="true" />;
  }
  return <img src={resolved} alt={alt} className={className} />;
};

async function upsertCollectionDoc(
  colName: 'menu_items' | 'sets' | 'campaigns' | 'site_settings',
  docId: string,
  createPayload: Record<string, unknown>,
  updatePayload: Record<string, unknown>
): Promise<void> {
  const ref = doc(db, colName, docId);
  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${colName}/${docId}`);
  }

  try {
    if (!exists) {
      await setDoc(ref, {
        ...createPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      exists ? OperationType.UPDATE : OperationType.CREATE,
      `${colName}/${docId}`
    );
  }
}

async function markCatalogIdDeleted(id: string): Promise<void> {
  const ref = doc(db, 'catalog_state', 'main');
  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'catalog_state/main');
  }

  try {
    if (!exists) {
      await setDoc(ref, {
        deletedIds: [id],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        deletedIds: arrayUnion(id),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      exists ? OperationType.UPDATE : OperationType.CREATE,
      'catalog_state/main'
    );
  }
}

interface AccountAdminViewProps {
  user: User | null;
  authReady: boolean;
  menuDishes: MenuItem[];
  sets: MenuItem[];
  campaigns: CampaignSlide[];
  siteSettings?: SiteSettings;
  campaignToken: string | null;
  campaignUsername: string | null;
  onCampaignAuthChange: (token: string | null, username: string | null) => void;
  onRefreshStorefront: () => Promise<void>;
  onToast: (msg: string) => void;
}

type AdminPortalTab = 'menu' | 'campaigns';
type FounderSubTab = 'menu' | 'sets' | 'campaigns' | 'settings';
type CampaignSubTab = 'sets' | 'campaigns';

export const AccountAdminView: React.FC<AccountAdminViewProps> = ({
  user,
  authReady,
  menuDishes,
  sets,
  campaigns,
  siteSettings = DEFAULT_SITE_SETTINGS,
  campaignToken,
  campaignUsername,
  onCampaignAuthChange,
  onRefreshStorefront,
  onToast,
}) => {
  const isMenuAdmin = isVerifiedAdmin(user);
  const isCampaignAdmin = Boolean(campaignToken);

  const [portalTab, setPortalTab] = useState<AdminPortalTab | null>(null);
  const [founderTab, setFounderTab] = useState<FounderSubTab>('menu');

  // Google Auth state (Qurucu paneli — Menyu)
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savingMenu, setSavingMenu] = useState(false);

  // Menu Dish Form State (Firestore)
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishSubtitle, setDishSubtitle] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishOrigPrice, setDishOrigPrice] = useState('');
  const [dishCategory, setDishCategory] =
    useState<Exclude<MenuCategoryId, 'hamisi' | 'setler'>>('toyuq-doneri');
  const [dishImage, setDishImage] = useState('');
  const [dishBadge, setDishBadge] = useState<'none' | 'bestseller' | 'popular' | 'new'>('none');

  // Admin paneli Auth state (Kampaniya & Setlər)
  const [campStatusLoaded, setCampStatusLoaded] = useState(false);
  const [campConfigured, setCampConfigured] = useState(true);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [campAuthBusy, setCampAuthBusy] = useState(false);
  const [campAuthError, setCampAuthError] = useState<string | null>(null);

  // Campaign & Set Admin CRUD state
  const [campSubTab, setCampSubTab] = useState<CampaignSubTab>('sets');
  const [savingCampOrSet, setSavingCampOrSet] = useState(false);

  // Set Form State
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [setName, setSetName] = useState('');
  const [setSubtitle, setSetSubtitle] = useState('');
  const [setDesc, setSetDesc] = useState('');
  const [setPrice, setSetPrice] = useState('');
  const [setOrigPrice, setSetOrigPrice] = useState('');
  const [setImage, setSetImage] = useState('');
  const [setBadge, setSetBadge] = useState<'none' | 'bestseller' | 'popular' | 'new'>('popular');
  const [setPopular, setSetPopular] = useState(true);

  // Campaign Form State
  const [editingCampId, setEditingCampId] = useState<string | null>(null);
  const [campKicker, setCampKicker] = useState('');
  const [campTitle, setCampTitle] = useState('');
  const [campHighlightTop, setCampHighlightTop] = useState('');
  const [campHighlightValue, setCampHighlightValue] = useState('');
  const [campHighlightSuffix, setCampHighlightSuffix] = useState('');
  const [campCtaLabel, setCampCtaLabel] = useState('İndi sifariş et');
  const [campImage, setCampImage] = useState('');
  const [campLinkedItemId, setCampLinkedItemId] = useState('');

  // Batch AI 4:3 auto-fit states
  const [batchMenuProgress, setBatchMenuProgress] = useState<string | null>(null);
  const [batchStoreProgress, setBatchStoreProgress] = useState<string | null>(null);

  // Founder Site Settings & Admin Credential Management state
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings>(siteSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [savingAdminCreds, setSavingAdminCreds] = useState(false);

  useEffect(() => {
    setSettingsDraft(siteSettings);
  }, [siteSettings]);

  const dishCategories = MENU_CATEGORIES.filter(
    (c): c is { id: Exclude<MenuCategoryId, 'hamisi' | 'setler'>; label: string } =>
      c.id !== 'hamisi' && c.id !== 'setler'
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/campaign-admin/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (!cancelled) {
          setCampConfigured(Boolean(data.configured));
          setCampStatusLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setCampStatusLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // --- QURUCU PANELİ (MENU ADMIN) ---
  const formatGoogleAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return `Bu domen ("${host}") Firebase Console -> Authentication -> Settings -> Authorized domains siyahısına əlavə edilməyib.`;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Giriş pəncərəsi bağlandı. Yenidən cəhd edin.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Brauzer pəncərəni blokladı. Aşağıdakı yönləndirmə düyməsi ilə daxil olun.';
    }
    return err instanceof Error ? err.message : 'Giriş zamanı xəta baş verdi.';
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onToast('Google hesabı ilə daxil oldunuz');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(formatGoogleAuthError(redirectErr));
          return;
        }
      }
      setAuthError(formatGoogleAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setAuthError(formatGoogleAuthError(err));
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      onToast('Qurucu panelindən çıxış edildi');
    } finally {
      setAuthBusy(false);
    }
  };

  const resetDishForm = () => {
    setEditingDishId(null);
    setDishName('');
    setDishSubtitle('');
    setDishDesc('');
    setDishPrice('');
    setDishOrigPrice('');
    setDishCategory('toyuq-doneri');
    setDishImage('');
    setDishBadge('none');
  };

  const startEditDish = (item: MenuItem) => {
    setPortalTab('menu');
    setFounderTab('menu');
    setEditingDishId(item.id);
    setDishName(item.name);
    setDishSubtitle(item.subtitle ?? '');
    setDishDesc(item.description ?? '');
    setDishPrice(String(item.price));
    setDishOrigPrice(item.originalPrice ? String(item.originalPrice) : '');
    setDishCategory(item.category === 'setler' ? 'toyuq-doneri' : item.category);
    setDishImage(item.image ?? '');
    setDishBadge(item.badgeType ?? 'none');
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMenuAdmin) return;

    const numericPrice = Number.parseFloat(dishPrice);
    const numericOrig = dishOrigPrice.trim() ? Number.parseFloat(dishOrigPrice) : undefined;
    if (!dishName.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      onToast('Ad və düzgün qiymət daxil edin');
      return;
    }

    setSavingMenu(true);
    const trimmedSub = dishSubtitle.trim().slice(0, 100);
    const trimmedDesc = dishDesc.trim().slice(0, 300);
    const trimmedImg = dishImage.trim().slice(0, 600);
    const defaultTag =
      dishBadge === 'bestseller'
        ? 'BestSeller'
        : dishBadge === 'popular'
          ? 'Populyar'
          : dishBadge === 'new'
            ? 'Yeni'
            : '';

    try {
      const cleanName = dishName.trim().slice(0, 80);
      const cleanPrice = Number(numericPrice.toFixed(2));
      const cleanOrig =
        numericOrig && !Number.isNaN(numericOrig) && numericOrig > 0
          ? Number(numericOrig.toFixed(2))
          : undefined;

      const createPayload: Record<string, unknown> = {
        name: cleanName,
        price: cleanPrice,
        category: dishCategory,
        isSet: false,
        isPopular: false,
      };
      if (trimmedSub) createPayload.subtitle = trimmedSub;
      if (trimmedDesc) createPayload.description = trimmedDesc;
      if (cleanOrig !== undefined) createPayload.originalPrice = cleanOrig;
      if (trimmedImg) createPayload.image = trimmedImg;
      if (defaultTag) createPayload.tag = defaultTag;
      if (dishBadge !== 'none') createPayload.badgeType = dishBadge;

      if (editingDishId) {
        const updatePayload: Record<string, unknown> = {
          name: cleanName,
          price: cleanPrice,
          category: dishCategory,
          isSet: false,
          isPopular: false,
          subtitle: trimmedSub ? trimmedSub : deleteField(),
          description: trimmedDesc ? trimmedDesc : deleteField(),
          originalPrice: cleanOrig !== undefined ? cleanOrig : deleteField(),
          image: trimmedImg ? trimmedImg : deleteField(),
          tag: defaultTag ? defaultTag : deleteField(),
          badgeType: dishBadge !== 'none' ? dishBadge : deleteField(),
        };

        await upsertCollectionDoc('menu_items', editingDishId, createPayload, updatePayload);

        if (editingDishId.startsWith('dish_') && user) {
          void user.getIdToken().then((idToken) =>
            fetch(`/api/founder/menu/${editingDishId}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                name: cleanName,
                subtitle: trimmedSub,
                description: trimmedDesc,
                price: cleanPrice,
                originalPrice: cleanOrig,
                category: dishCategory,
                image: trimmedImg,
                tag: defaultTag || undefined,
                badgeType: dishBadge !== 'none' ? dishBadge : undefined,
              }),
            }).catch(() => {})
          );
        }
        onToast('Menyu məhsulu yeniləndi');
      } else {
        await addDoc(collection(db, 'menu_items'), {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onToast('Yeni menyu məhsulu əlavə olundu');
      }
      resetDishForm();
    } catch (err) {
      handleFirestoreError(
        err,
        editingDishId ? OperationType.UPDATE : OperationType.CREATE,
        'menu_items'
      );
    } finally {
      setSavingMenu(false);
    }
  };

  const handleDeleteDish = async (id: string) => {
    if (!isMenuAdmin) return;
    try {
      await deleteDoc(doc(db, 'menu_items', id));
      if (id.startsWith('dish_') || DEFAULT_MENU_ITEMS.some((m) => m.id === id)) {
        await markCatalogIdDeleted(id);
        if (user) {
          void user.getIdToken().then((idToken) =>
            fetch(`/api/founder/menu/${id}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${idToken}` },
            }).catch(() => {})
          );
        }
      }
      if (editingDishId === id) resetDishForm();
      onToast('Məhsul silindi');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `menu_items/${id}`);
    }
  };

  // --- ADMİN PANELİ (CAMPAIGN & SET ADMIN) ---
  const handleCampaignAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCampAuthError(null);
    setCampAuthBusy(true);

    const endpoint = campConfigured ? '/api/campaign-admin/login' : '/api/campaign-admin/claim';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
        setCampAuthError(
          'Bu hostinqdə (statik saytda) Admin Paneli serveri aktiv deyil. Dəyişikliklər üçün Qurucu Panelindən (Google girişi) istifadə edin.'
        );
        return;
      }
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        setCampAuthError(data.error || 'Giriş alınmadı.');
        return;
      }

      setCampConfigured(true);
      setLoginPass('');
      onCampaignAuthChange(data.token, data.username ?? loginUser.trim());
      onToast('Admin panelinə daxil oldunuz');
    } catch {
      setCampAuthError('Serverlə əlaqə xətası.');
    } finally {
      setCampAuthBusy(false);
    }
  };

  const getStorefrontAuthToken = async (): Promise<string | null> => {
    if (isMenuAdmin && user) {
      return user.getIdToken();
    }
    return campaignToken;
  };

  const resetSetForm = () => {
    setEditingSetId(null);
    setSetName('');
    setSetSubtitle('');
    setSetDesc('');
    setSetPrice('');
    setSetOrigPrice('');
    setSetImage('');
    setSetBadge('popular');
    setSetPopular(true);
  };

  const startEditSet = (item: MenuItem) => {
    if (portalTab === 'menu' && isMenuAdmin) {
      setFounderTab('sets');
    } else {
      setPortalTab('campaigns');
      setCampSubTab('sets');
    }
    setEditingSetId(item.id);
    setSetName(item.name);
    setSetSubtitle(item.subtitle ?? '');
    setSetDesc(item.description ?? '');
    setSetPrice(String(item.price));
    setSetOrigPrice(item.originalPrice ? String(item.originalPrice) : '');
    setSetImage(item.image ?? '');
    setSetBadge(item.badgeType ?? 'none');
    setSetPopular(item.isPopular);
  };

  const handleSaveSet = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number.parseFloat(setPrice);
    const numericOrig = setOrigPrice.trim() ? Number.parseFloat(setOrigPrice) : undefined;
    if (!setName.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      onToast('Set adı və düzgün qiymət daxil edin');
      return;
    }

    const cleanName = setName.trim().slice(0, 80);
    const cleanSub = setSubtitle.trim().slice(0, 100);
    const cleanDesc = setDesc.trim().slice(0, 300);
    const cleanImg = setImage.trim().slice(0, 600);
    const cleanPrice = Number(numericPrice.toFixed(2));
    const cleanOrig =
      numericOrig && !Number.isNaN(numericOrig) && numericOrig > 0
        ? Number(numericOrig.toFixed(2))
        : undefined;
    const tagVal =
      setBadge === 'bestseller'
        ? 'BestSeller'
        : setBadge === 'popular'
          ? 'Populyar'
          : setBadge === 'new'
            ? 'Yeni'
            : undefined;

    setSavingCampOrSet(true);
    try {
      if (isMenuAdmin) {
        const targetId =
          editingSetId ||
          `set_fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

        const createPayload: Record<string, unknown> = {
          name: cleanName,
          price: cleanPrice,
          category: 'setler',
          isSet: true,
          isPopular: setPopular,
        };
        if (cleanSub) createPayload.subtitle = cleanSub;
        if (cleanDesc) createPayload.description = cleanDesc;
        if (cleanOrig !== undefined) createPayload.originalPrice = cleanOrig;
        if (cleanImg) createPayload.image = cleanImg;
        if (tagVal) createPayload.tag = tagVal;
        if (setBadge !== 'none') createPayload.badgeType = setBadge;

        const updatePayload: Record<string, unknown> = {
          name: cleanName,
          price: cleanPrice,
          category: 'setler',
          isSet: true,
          isPopular: setPopular,
          subtitle: cleanSub ? cleanSub : deleteField(),
          description: cleanDesc ? cleanDesc : deleteField(),
          originalPrice: cleanOrig !== undefined ? cleanOrig : deleteField(),
          image: cleanImg ? cleanImg : deleteField(),
          tag: tagVal ? tagVal : deleteField(),
          badgeType: setBadge !== 'none' ? setBadge : deleteField(),
        };

        await upsertCollectionDoc('sets', targetId, createPayload, updatePayload);

        const token = await getStorefrontAuthToken();
        if (token && editingSetId) {
          void fetch(`/api/sets/${editingSetId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: cleanName,
              subtitle: cleanSub,
              description: cleanDesc,
              price: cleanPrice,
              originalPrice: cleanOrig,
              image: cleanImg,
              tag: tagVal,
              badgeType: setBadge !== 'none' ? setBadge : undefined,
              isPopular: setPopular,
            }),
          }).catch(() => {});
        }

        resetSetForm();
        onToast(editingSetId ? 'Set yeniləndi' : 'Yeni set əlavə olundu');
        return;
      }

      const token = await getStorefrontAuthToken();
      if (!token) return;
      const res = await fetch(editingSetId ? `/api/sets/${editingSetId}` : '/api/sets', {
        method: editingSetId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: cleanName,
          subtitle: cleanSub,
          description: cleanDesc,
          price: cleanPrice,
          originalPrice: cleanOrig,
          image: cleanImg,
          tag: tagVal,
          badgeType: setBadge !== 'none' ? setBadge : undefined,
          isPopular: setPopular,
        }),
      });

      if (res.status === 401) {
        if (portalTab === 'campaigns') {
          onCampaignAuthChange(null, null);
        }
        onToast('Sessiya bitib, yenidən giriş edin');
        return;
      }
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        onToast(err.error || 'Xəta baş verdi');
        return;
      }

      await onRefreshStorefront();
      resetSetForm();
      onToast(editingSetId ? 'Set yeniləndi' : 'Yeni set əlavə olundu');
    } finally {
      setSavingCampOrSet(false);
    }
  };

  const handleDeleteSet = async (id: string) => {
    if (isMenuAdmin) {
      try {
        await deleteDoc(doc(db, 'sets', id));
        if (DEFAULT_SETS.some((s) => s.id === id) || !id.startsWith('set_fs_')) {
          await markCatalogIdDeleted(id);
        }
        const token = await getStorefrontAuthToken();
        if (token) {
          void fetch(`/api/sets/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        }
        if (editingSetId === id) resetSetForm();
        onToast('Set silindi');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sets/${id}`);
      }
      return;
    }

    const token = await getStorefrontAuthToken();
    if (!token) return;
    const res = await fetch(`/api/sets/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      if (portalTab === 'campaigns') {
        onCampaignAuthChange(null, null);
      }
      return;
    }
    if (res.ok) {
      if (editingSetId === id) resetSetForm();
      await onRefreshStorefront();
      onToast('Set silindi');
    }
  };

  const resetCampForm = () => {
    setEditingCampId(null);
    setCampKicker('');
    setCampTitle('');
    setCampHighlightTop('');
    setCampHighlightValue('');
    setCampHighlightSuffix('');
    setCampCtaLabel('İndi sifariş et');
    setCampImage('');
    setCampLinkedItemId('');
  };

  const startEditCamp = (camp: CampaignSlide) => {
    if (portalTab === 'menu' && isMenuAdmin) {
      setFounderTab('campaigns');
    } else {
      setPortalTab('campaigns');
      setCampSubTab('campaigns');
    }
    setEditingCampId(camp.id);
    setCampKicker(camp.kicker ?? '');
    setCampTitle(camp.title);
    setCampHighlightTop(camp.highlightTop ?? '');
    setCampHighlightValue(camp.highlightValue);
    setCampHighlightSuffix(camp.highlightSuffix ?? '');
    setCampCtaLabel(camp.ctaLabel);
    setCampImage(camp.image ?? '');
    setCampLinkedItemId(camp.linkedItemId ?? '');
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campTitle.trim() || !campHighlightValue.trim()) {
      onToast('Kampaniya başlığı və yeni qiymət vacibdir');
      return;
    }

    const cleanKicker = campKicker.trim().slice(0, 80);
    const cleanTitle = campTitle.trim().slice(0, 80);
    const cleanHighlightTop = campHighlightTop.trim().slice(0, 80);
    const cleanHighlightValue = campHighlightValue.trim().slice(0, 20);
    const cleanHighlightSuffix = campHighlightSuffix.trim().slice(0, 40);
    const cleanCtaLabel = (campCtaLabel.trim() || 'İndi sifariş et').slice(0, 40);
    const cleanImage = campImage.trim().slice(0, 600);
    const cleanLinked = campLinkedItemId.trim().slice(0, 128);

    setSavingCampOrSet(true);
    try {
      if (isMenuAdmin) {
        const targetId =
          editingCampId ||
          `camp_fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

        const createPayload: Record<string, unknown> = {
          title: cleanTitle,
          highlightValue: cleanHighlightValue,
          ctaLabel: cleanCtaLabel,
        };
        if (cleanKicker) createPayload.kicker = cleanKicker;
        if (cleanHighlightTop) createPayload.highlightTop = cleanHighlightTop;
        if (cleanHighlightSuffix) createPayload.highlightSuffix = cleanHighlightSuffix;
        if (cleanImage) createPayload.image = cleanImage;
        if (cleanLinked) createPayload.linkedItemId = cleanLinked;

        const updatePayload: Record<string, unknown> = {
          title: cleanTitle,
          highlightValue: cleanHighlightValue,
          ctaLabel: cleanCtaLabel,
          kicker: cleanKicker ? cleanKicker : deleteField(),
          highlightTop: cleanHighlightTop ? cleanHighlightTop : deleteField(),
          highlightSuffix: cleanHighlightSuffix ? cleanHighlightSuffix : deleteField(),
          image: cleanImage ? cleanImage : deleteField(),
          linkedItemId: cleanLinked ? cleanLinked : deleteField(),
        };

        await upsertCollectionDoc('campaigns', targetId, createPayload, updatePayload);

        const token = await getStorefrontAuthToken();
        if (token && editingCampId) {
          void fetch(`/api/campaigns/${editingCampId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              kicker: cleanKicker,
              title: cleanTitle,
              highlightTop: cleanHighlightTop,
              highlightValue: cleanHighlightValue,
              highlightSuffix: cleanHighlightSuffix,
              ctaLabel: cleanCtaLabel,
              image: cleanImage,
              linkedItemId: cleanLinked,
            }),
          }).catch(() => {});
        }

        resetCampForm();
        onToast(editingCampId ? 'Kampaniya yeniləndi' : 'Yeni kampaniya əlavə olundu');
        return;
      }

      const token = await getStorefrontAuthToken();
      if (!token) return;
      const res = await fetch(
        editingCampId ? `/api/campaigns/${editingCampId}` : '/api/campaigns',
        {
          method: editingCampId ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            kicker: cleanKicker,
            title: cleanTitle,
            highlightTop: cleanHighlightTop,
            highlightValue: cleanHighlightValue,
            highlightSuffix: cleanHighlightSuffix,
            ctaLabel: cleanCtaLabel,
            image: cleanImage,
            linkedItemId: cleanLinked,
          }),
        }
      );

      if (res.status === 401) {
        if (portalTab === 'campaigns') {
          onCampaignAuthChange(null, null);
        }
        onToast('Sessiya bitib, yenidən giriş edin');
        return;
      }
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        onToast(err.error || 'Xəta baş verdi');
        return;
      }

      await onRefreshStorefront();
      resetCampForm();
      onToast(editingCampId ? 'Kampaniya yeniləndi' : 'Yeni kampaniya əlavə olundu');
    } finally {
      setSavingCampOrSet(false);
    }
  };

  const handleDeleteCamp = async (id: string) => {
    if (isMenuAdmin) {
      try {
        await deleteDoc(doc(db, 'campaigns', id));
        if (DEFAULT_CAMPAIGNS.some((c) => c.id === id) || !id.startsWith('camp_fs_')) {
          await markCatalogIdDeleted(id);
        }
        const token = await getStorefrontAuthToken();
        if (token) {
          void fetch(`/api/campaigns/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        }
        if (editingCampId === id) resetCampForm();
        onToast('Kampaniya silindi');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `campaigns/${id}`);
      }
      return;
    }

    const token = await getStorefrontAuthToken();
    if (!token) return;
    const res = await fetch(`/api/campaigns/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      if (portalTab === 'campaigns') {
        onCampaignAuthChange(null, null);
      }
      return;
    }
    if (res.ok) {
      if (editingCampId === id) resetCampForm();
      await onRefreshStorefront();
      onToast('Kampaniya silindi');
    }
  };

  const handleBatchFixMenuImages = async () => {
    if (!user || batchMenuProgress) return;
    const candidates = menuDishes.filter((d) => Boolean(d.image));
    if (candidates.length === 0) {
      onToast('Yenilənəcək menyu şəkli yoxdur');
      return;
    }

    setBatchMenuProgress('Yoxlanır...');
    let fixedCount = 0;
    try {
      const idToken = await user.getIdToken();
      for (let i = 0; i < candidates.length; i += 1) {
        const dish = candidates[i];
        if (!dish.image) continue;
        const already43 = await isImageAspect4By3(dish.image);
        if (already43) continue;

        setBatchMenuProgress(`AI düzəldir (${i + 1}/${candidates.length})...`);
        const fitted = await fitImageWithAi({ existingUrl: dish.image }, 'dish', idToken);
        const newUrl = await uploadPermanentImageToFirestore(fitted.fittedDataUrl);

        const createPayload: Record<string, unknown> = {
          name: dish.name.slice(0, 80),
          price: Number(dish.price),
          category: dish.category,
          isSet: false,
          isPopular: false,
          image: newUrl,
        };
        if (dish.subtitle) createPayload.subtitle = dish.subtitle.slice(0, 100);
        if (dish.description) createPayload.description = dish.description.slice(0, 300);
        if (typeof dish.originalPrice === 'number') createPayload.originalPrice = dish.originalPrice;
        if (dish.tag) createPayload.tag = dish.tag.slice(0, 30);
        if (dish.badgeType) createPayload.badgeType = dish.badgeType;

        await upsertCollectionDoc('menu_items', dish.id, createPayload, { image: newUrl });
        fixedCount += 1;
      }
      onToast(
        fixedCount > 0
          ? `${fixedCount} menyu şəkli 4:3 ölçüyə düzəldildi`
          : 'Bütün menyu şəkilləri artıq 4:3 ölçüsündədir'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Şəkillər yenilənərkən xəta baş verdi');
    } finally {
      setBatchMenuProgress(null);
    }
  };

  const handleBatchFixStorefrontImages = async () => {
    const token = await getStorefrontAuthToken();
    if (!token && !isMenuAdmin) return;
    if (batchStoreProgress) return;
    const setTargets = sets.filter((s) => Boolean(s.image));
    const campTargets = campaigns.filter((c) => Boolean(c.image));
    const total = setTargets.length + campTargets.length;
    if (total === 0) {
      onToast('Yenilənəcək set və ya kampaniya şəkli yoxdur');
      return;
    }

    setBatchStoreProgress('Yoxlanır...');
    let fixedCount = 0;
    let processed = 0;
    try {
      for (const s of setTargets) {
        processed += 1;
        if (!s.image) continue;
        const already43 = await isImageAspect4By3(s.image);
        if (already43) continue;

        setBatchStoreProgress(`AI düzəldir (${processed}/${total})...`);
        const fitted = await fitImageWithAi({ existingUrl: s.image }, 'set', token || '');
        if (isMenuAdmin) {
          const newUrl = await uploadPermanentImageToFirestore(fitted.fittedDataUrl);
          const createPayload: Record<string, unknown> = {
            name: s.name.slice(0, 80),
            price: Number(s.price),
            category: 'setler',
            isSet: true,
            isPopular: Boolean(s.isPopular),
            image: newUrl,
          };
          if (s.subtitle) createPayload.subtitle = s.subtitle.slice(0, 100);
          if (s.description) createPayload.description = s.description.slice(0, 300);
          if (typeof s.originalPrice === 'number') createPayload.originalPrice = s.originalPrice;
          if (s.tag) createPayload.tag = s.tag.slice(0, 30);
          if (s.badgeType) createPayload.badgeType = s.badgeType;
          await upsertCollectionDoc('sets', s.id, createPayload, { image: newUrl });
        } else {
          const newUrl = await uploadFittedImage(fitted.fittedDataUrl, token || '');
          const putRes = await fetch(`/api/sets/${s.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: s.name,
              subtitle: s.subtitle ?? '',
              description: s.description,
              price: s.price,
              originalPrice: s.originalPrice,
              image: newUrl,
              tag: s.tag,
              badgeType: s.badgeType,
              isPopular: s.isPopular,
            }),
          });
          if (!putRes.ok) throw new Error('Set yenilənə bilmədi.');
        }
        fixedCount += 1;
      }

      for (const c of campTargets) {
        processed += 1;
        if (!c.image) continue;
        const already43 = await isImageAspect4By3(c.image);
        if (already43) continue;

        setBatchStoreProgress(`AI düzəldir (${processed}/${total})...`);
        const fitted = await fitImageWithAi({ existingUrl: c.image }, 'campaign', token || '');
        if (isMenuAdmin) {
          const newUrl = await uploadPermanentImageToFirestore(fitted.fittedDataUrl);
          const createPayload: Record<string, unknown> = {
            title: c.title.slice(0, 80),
            highlightValue: c.highlightValue.slice(0, 20),
            ctaLabel: (c.ctaLabel || 'İndi sifariş et').slice(0, 40),
            image: newUrl,
          };
          if (c.kicker) createPayload.kicker = c.kicker.slice(0, 80);
          if (c.highlightTop) createPayload.highlightTop = c.highlightTop.slice(0, 80);
          if (c.highlightSuffix) createPayload.highlightSuffix = c.highlightSuffix.slice(0, 40);
          if (c.linkedItemId) createPayload.linkedItemId = c.linkedItemId.slice(0, 128);
          await upsertCollectionDoc('campaigns', c.id, createPayload, { image: newUrl });
        } else {
          const newUrl = await uploadFittedImage(fitted.fittedDataUrl, token || '');
          const putRes = await fetch(`/api/campaigns/${c.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              kicker: c.kicker ?? '',
              title: c.title,
              highlightTop: c.highlightTop ?? '',
              highlightValue: c.highlightValue,
              highlightSuffix: c.highlightSuffix ?? '',
              ctaLabel: c.ctaLabel,
              image: newUrl,
              linkedItemId: c.linkedItemId ?? '',
            }),
          });
          if (!putRes.ok) throw new Error('Kampaniya yenilənə bilmədi.');
        }
        fixedCount += 1;
      }

      if (!isMenuAdmin) {
        await onRefreshStorefront();
      }
      onToast(
        fixedCount > 0
          ? `${fixedCount} set/kampaniya şəkli 4:3 ölçüyə düzəldildi`
          : 'Bütün set və kampaniya şəkilləri artıq 4:3 ölçüsündədir'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Şəkillər yenilənərkən xəta baş verdi');
    } finally {
      setBatchStoreProgress(null);
    }
  };

  // --- FOUNDER SITE SETTINGS & ADMIN CREDENTIALS ---
  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMenuAdmin || !user) return;
    setSavingSettings(true);
    try {
      const cleanPhone = settingsDraft.whatsappNumber.replace(/\D/g, '').slice(0, 20);
      const normalized: SiteSettings = {
        brandTitle:
          (settingsDraft.brandTitle.trim() || DEFAULT_SITE_SETTINGS.brandTitle).slice(0, 40),
        brandSubtitle:
          (settingsDraft.brandSubtitle.trim() || DEFAULT_SITE_SETTINGS.brandSubtitle).slice(0, 40),
        whatsappNumber:
          cleanPhone.length >= 5 ? cleanPhone : DEFAULT_SITE_SETTINGS.whatsappNumber,
        adEnabled: Boolean(settingsDraft.adEnabled),
        adBrand: settingsDraft.adBrand.trim().slice(0, 24),
        adSubBrand: settingsDraft.adSubBrand.trim().slice(0, 24),
        adBadge: settingsDraft.adBadge.trim().slice(0, 20),
        adSubtitle: settingsDraft.adSubtitle.trim().slice(0, 140),
        adCtaLabel: settingsDraft.adCtaLabel.trim().slice(0, 28),
        adUrl: settingsDraft.adUrl.trim().slice(0, 300),
        searchPlaceholder:
          (
            settingsDraft.searchPlaceholder.trim() || DEFAULT_SITE_SETTINGS.searchPlaceholder
          ).slice(0, 80),
        campaignsTitle:
          (settingsDraft.campaignsTitle.trim() || DEFAULT_SITE_SETTINGS.campaignsTitle).slice(
            0,
            40
          ),
        popularSetsTitle:
          (
            settingsDraft.popularSetsTitle.trim() || DEFAULT_SITE_SETTINGS.popularSetsTitle
          ).slice(0, 40),
      };

      const fsPayload: Record<string, unknown> = { ...normalized };
      await upsertCollectionDoc('site_settings', 'main', fsPayload, fsPayload);

      void user.getIdToken().then((idToken) =>
        fetch('/api/founder/settings', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(normalized),
        }).catch(() => {})
      );

      onToast('Sayt ayarları buludda saxlandı');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'site_settings/main');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMenuAdmin || !user) return;
    if (newAdminUser.trim().length < 3 || newAdminPass.length < 4) {
      onToast('Admin adı ən az 3, şifrə 4 simvol olmalıdır');
      return;
    }
    setSavingAdminCreds(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/founder/admin-credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          username: newAdminUser.trim(),
          password: newAdminPass,
        }),
      });
      const data = (await res.json()) as { error?: string; username?: string };
      if (!res.ok) {
        onToast(data.error || 'Admin məlumatları yenilənmədi');
        return;
      }
      setCampConfigured(true);
      setNewAdminUser('');
      setNewAdminPass('');
      onToast(`Admin girişi yeniləndi (${data.username})`);
    } catch {
      onToast('Serverlə əlaqə xətası');
    } finally {
      setSavingAdminCreds(false);
    }
  };

  const linkableItems = [...sets, ...menuDishes];

  const renderSetsManagement = () => (
    <>
      <form
        onSubmit={handleSaveSet}
        className="space-y-2.5 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#D4AF66]">
            {editingSetId ? 'Seti redaktə et' : 'Yeni set əlavə et'}
          </h2>
          {editingSetId && (
            <button
              type="button"
              onClick={resetSetForm}
              className="text-[11px] text-[#9F978A]"
            >
              Ləğv et
            </button>
          )}
        </div>

        <input
          type="text"
          required
          maxLength={80}
          value={setName}
          onChange={(e) => setSetName(e.target.value)}
          placeholder="Set adı (məs. Toyuq Dönər Seti)"
          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
        />

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-[#9F978A]">Set qrupu:</span>
            {PRESET_SET_GROUPS.map((group) => {
              const active = setSubtitle.trim().toLowerCase() === group.toLowerCase();
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => setSetSubtitle(group)}
                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors ${
                    active
                      ? 'border-[#F1D58E] bg-[#D4AF66] text-[#11100E] font-semibold'
                      : 'border-[#D4AF66]/25 bg-[#0E0C0A] text-[#D8CFC2] hover:border-[#D4AF66]/60'
                  }`}
                >
                  {group}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            maxLength={100}
            value={setSubtitle}
            onChange={(e) => setSetSubtitle(e.target.value)}
            placeholder="Set qrupu / alt yazı (məs. Ailə seti, Dostlar seti)"
            className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
          />
        </div>

        <textarea
          rows={2}
          maxLength={300}
          value={setDesc}
          onChange={(e) => setSetDesc(e.target.value)}
          placeholder="Setin tərkibi..."
          className="w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] p-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
        />

        <div className="grid grid-cols-3 gap-2">
          <input
            type="number"
            step="0.01"
            min="0.1"
            required
            value={setPrice}
            onChange={(e) => setSetPrice(e.target.value)}
            placeholder="Qiymət (₼)"
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
          />
          <input
            type="number"
            step="0.01"
            min="0.1"
            value={setOrigPrice}
            onChange={(e) => setSetOrigPrice(e.target.value)}
            placeholder="Köhnə qiymət"
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
          />
          <select
            value={setBadge}
            onChange={(e) =>
              setSetBadge(e.target.value as 'none' | 'bestseller' | 'popular' | 'new')
            }
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
          >
            <option value="none">Nişan yox</option>
            <option value="bestseller">BestSeller</option>
            <option value="popular">Populyar</option>
            <option value="new">Yeni</option>
          </select>
        </div>

        <ImageUploadField
          label="Set şəkli"
          slotType="set"
          value={setImage}
          onChange={setSetImage}
          getAuthToken={getStorefrontAuthToken}
          uploadImage={isMenuAdmin ? uploadPermanentImageToFirestore : undefined}
          onError={onToast}
        />

        <label className="inline-flex items-center gap-2 text-xs text-[#D8CFC2] cursor-pointer">
          <input
            type="checkbox"
            checked={setPopular}
            onChange={(e) => setSetPopular(e.target.checked)}
            className="accent-[#D4AF66]"
          />
          <span>Əsas səhifədə göstər</span>
        </label>

        <button
          type="submit"
          disabled={savingCampOrSet}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>
            {savingCampOrSet
              ? 'Yadda saxlanır...'
              : editingSetId
                ? 'Seti yenilə'
                : 'Set əlavə et'}
          </span>
        </button>
      </form>

      <div className="space-y-2">
        {sets.length === 0 ? (
          <p className="rounded-2xl border border-[#D4AF66]/15 bg-[#15120F] p-4 text-center text-xs text-[#9F978A]">
            Hələ set əlavə edilməyib.
          </p>
        ) : (
          sets.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF66]/20 bg-[#15120F] p-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {item.image && (
                  <CloudThumb
                    src={item.image}
                    alt={item.name}
                    className="w-14 aspect-[4/3] shrink-0 rounded-lg object-cover border border-[#D4AF66]/20"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F7F2E8]">{item.name}</p>
                  <p className="text-[10.5px] text-[#9F978A]">
                    {item.price.toFixed(2)}₼{item.isPopular ? ' · Əsas səhifə' : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditSet(item)}
                  aria-label={`${item.name} düzəlt`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF66]/25 text-[#D4AF66]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSet(item.id)}
                  aria-label={`${item.name} sil`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/25 text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );

  const renderCampaignsManagement = () => (
    <>
      <form
        onSubmit={handleSaveCampaign}
        className="space-y-2.5 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#D4AF66]">
            {editingCampId ? 'Kampaniyanı redaktə et' : 'Yeni kampaniya əlavə et'}
          </h2>
          {editingCampId && (
            <button
              type="button"
              onClick={resetCampForm}
              className="text-[11px] text-[#9F978A]"
            >
              Ləğv et
            </button>
          )}
        </div>

        <input
          type="text"
          maxLength={80}
          value={campKicker}
          onChange={(e) => setCampKicker(e.target.value)}
          placeholder="Nişan (məs. BESTSELLER, POPULYAR, YENİ)"
          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
        />

        <input
          type="text"
          required
          maxLength={80}
          value={campTitle}
          onChange={(e) => setCampTitle(e.target.value)}
          placeholder="Başlıq (məs. Toyuq Dönəri)"
          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
        />

        <input
          type="text"
          maxLength={80}
          value={campHighlightTop}
          onChange={(e) => setCampHighlightTop(e.target.value)}
          placeholder="Tərkib / təsvir (məs. İsti lavaş, sous və tərəvəz)"
          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            required
            maxLength={20}
            value={campHighlightValue}
            onChange={(e) => setCampHighlightValue(e.target.value)}
            placeholder="Yeni qiymət (məs. 2₼)"
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
          />
          <input
            type="text"
            maxLength={40}
            value={campHighlightSuffix}
            onChange={(e) => setCampHighlightSuffix(e.target.value)}
            placeholder="Köhnə qiymət (məs. 2.5₼)"
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            maxLength={40}
            value={campCtaLabel}
            onChange={(e) => setCampCtaLabel(e.target.value)}
            placeholder="Düymə mətni"
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
          />
          <select
            value={campLinkedItemId}
            onChange={(e) => setCampLinkedItemId(e.target.value)}
            className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
          >
            <option value="">Əlaqəli məhsul (istəyə bağlı)</option>
            {linkableItems.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <ImageUploadField
          label="Kampaniya şəkli"
          slotType="campaign"
          value={campImage}
          onChange={setCampImage}
          getAuthToken={getStorefrontAuthToken}
          uploadImage={isMenuAdmin ? uploadPermanentImageToFirestore : undefined}
          onError={onToast}
        />

        <button
          type="submit"
          disabled={savingCampOrSet}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>
            {savingCampOrSet ? 'Yadda saxlanır...' : editingCampId ? 'Yenilə' : 'Kampaniya əlavə et'}
          </span>
        </button>
      </form>

      <div className="space-y-2">
        {campaigns.length === 0 ? (
          <p className="rounded-2xl border border-[#D4AF66]/15 bg-[#15120F] p-4 text-center text-xs text-[#9F978A]">
            Hələ kampaniya əlavə edilməyib.
          </p>
        ) : (
          campaigns.map((camp) => (
            <div
              key={camp.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF66]/20 bg-[#15120F] p-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {camp.image && (
                  <CloudThumb
                    src={camp.image}
                    alt={camp.title}
                    className="w-14 aspect-[4/3] shrink-0 rounded-lg object-cover border border-[#D4AF66]/20"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F7F2E8]">{camp.title}</p>
                  <p className="text-[10.5px] text-[#9F978A]">
                    {camp.highlightSuffix && (
                      <span className="line-through mr-1.5 opacity-70">{camp.highlightSuffix}</span>
                    )}
                    <span className="text-[#E4C27A] font-semibold">{camp.highlightValue}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditCamp(camp)}
                  aria-label={`${camp.title} düzəlt`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF66]/25 text-[#D4AF66]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCamp(camp.id)}
                  aria-label={`${camp.title} sil`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/25 text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );

  return (
    <main className="relative z-10 px-3 pt-3 pb-24 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="h-4 w-[2.5px] rounded-full bg-[#D4AF66]" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold text-[#F7F2E8]">
              {portalTab === 'menu'
                ? 'Qurucu Paneli'
                : portalTab === 'campaigns'
                  ? 'Admin Paneli'
                  : 'İdarəetmə'}
            </h1>
          </div>
          <p className="mt-0.5 text-[11px] text-[#9F978A]">
            {portalTab === null
              ? 'Davam etmək üçün idarəetmə panelini seçin'
              : portalTab === 'menu'
                ? 'Menyu, setlər, kampaniyalar və sayt ayarlarının tam idarəsi'
                : 'Ad və şifrə ilə kampaniya və setlərin idarəsi'}
          </p>
        </div>

        {portalTab !== null && (
          <button
            type="button"
            onClick={() => setPortalTab(null)}
            className="h-8 rounded-full border border-[#D4AF66]/35 bg-[#15120F] px-3 text-[11px] font-medium text-[#D4AF66] hover:border-[#D4AF66]"
          >
            Panellər
          </button>
        )}
      </div>

      {/* PANEL CHOOSER */}
      {portalTab === null ? (
        <div className="grid grid-cols-1 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setPortalTab('menu')}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF66]/30 bg-[#15120F] p-4 text-left transition-colors hover:border-[#D4AF66]/70"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4AF66]/30 bg-[#D4AF66]/10 text-[#D4AF66]">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-[#F7F2E8]">Qurucu paneli</h2>
                <p className="mt-0.5 text-[11px] text-[#9F978A]">
                  Google ilə giriş · Tam idarəetmə (Menyu, Set, Kampaniya, Ayarlar)
                </p>
              </div>
            </div>
            {isMenuAdmin ? (
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#D4AF66]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9F978A] group-hover:text-[#D4AF66]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setPortalTab('campaigns')}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF66]/30 bg-[#15120F] p-4 text-left transition-colors hover:border-[#D4AF66]/70"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4AF66]/30 bg-[#D4AF66]/10 text-[#D4AF66]">
                <KeyRound className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-[#F7F2E8]">Admin paneli</h2>
                <p className="mt-0.5 text-[11px] text-[#9F978A]">
                  Ad və şifrə ilə giriş · Kampaniya və Setlər
                </p>
              </div>
            </div>
            {isCampaignAdmin ? (
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#D4AF66]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9F978A] group-hover:text-[#D4AF66]" />
            )}
          </button>
        </div>
      ) : portalTab === 'menu' ? (
        /* PANEL 1: QURUCU PANELİ (Google Sign-In) */
        <div className="space-y-3.5">
          <section className="rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5">
            {!authReady ? (
              <p className="text-xs text-[#9F978A]">Yüklənir...</p>
            ) : !user ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[#C8BFB2]">
                  Menyu məhsullarını idarə etmək üçün Google hesabınızla giriş edin.
                </p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignIn}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] shadow-md transition-opacity disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? 'Giriş edilir...' : 'Google ilə giriş et'}</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleRedirectSignIn}
                  className="w-full text-center text-[11px] font-medium text-[#D4AF66]/85 underline-offset-2 hover:text-[#E4C27A] hover:underline disabled:opacity-50"
                >
                  Pəncərə açılmırsa, yönləndirmə ilə daxil ol
                </button>
                {authError && <p className="text-[11px] leading-relaxed text-red-400">{authError}</p>}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? 'Hesab'}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full border border-[#D4AF66]/45 object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF66]/45 bg-[#D4AF66]/15 text-sm font-bold text-[#D4AF66]">
                      {(user.email?.[0] ?? 'U').toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-[#F7F2E8]">
                        {user.displayName || 'Google Hesabı'}
                      </p>
                      {isMenuAdmin && (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#D4AF66]" />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[#9F978A]">{user.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignOut}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#D4AF66]/35 px-3 text-[11px] font-medium text-[#D4AF66] hover:bg-[#D4AF66] hover:text-[#11100E]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Çıxış</span>
                </button>
              </div>
            )}
          </section>

          {user && !isMenuAdmin && (
            <div className="rounded-2xl border border-[#D4AF66]/20 bg-[#15120F] p-3.5 text-xs text-[#9F978A]">
              Bu hesab üçün menyu idarəetmə səlahiyyəti aktiv deyil.
            </div>
          )}

          {isMenuAdmin && (
            <section className="space-y-3">
              {/* 4-Tab Founder Super-Control Switcher */}
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#D4AF66]/20 bg-[#15120F] p-1">
                {(
                  [
                    { id: 'menu', label: `Menyu (${menuDishes.length})` },
                    { id: 'sets', label: `Set (${sets.length})` },
                    { id: 'campaigns', label: `Kamp (${campaigns.length})` },
                    { id: 'settings', label: 'Ayarlar' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFounderTab(tab.id)}
                    className={`flex h-8 items-center justify-center rounded-lg px-1 text-[11px] font-medium transition-colors ${
                      founderTab === tab.id
                        ? 'bg-[#D4AF66] text-[#11100E] font-semibold'
                        : 'text-[#9F978A] hover:text-[#F7F2E8]'
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                  </button>
                ))}
              </div>

              {founderTab === 'menu' ? (
                <>
                  <form
                    onSubmit={handleSaveDish}
                    className="space-y-2.5 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-[#D4AF66]">
                        {editingDishId ? 'Yeməyi redaktə et' : 'Yeni menyu məhsulu əlavə et'}
                      </h2>
                      {editingDishId && (
                        <button
                          type="button"
                          onClick={resetDishForm}
                          className="text-[11px] text-[#9F978A] hover:text-[#F7F2E8]"
                        >
                          Ləğv et
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="Yemək adı (məs. Toyuq Dönəri Lavaşda)"
                      className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={dishSubtitle}
                        onChange={(e) => setDishSubtitle(e.target.value)}
                        placeholder="Qısa alt yazı"
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <select
                        value={dishCategory}
                        onChange={(e) =>
                          setDishCategory(
                            e.target.value as Exclude<MenuCategoryId, 'hamisi' | 'setler'>
                          )
                        }
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                      >
                        {dishCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      maxLength={300}
                      value={dishDesc}
                      onChange={(e) => setDishDesc(e.target.value)}
                      placeholder="Tərkib və təsvir..."
                      className="w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] p-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                    />

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.1"
                        required
                        value={dishPrice}
                        onChange={(e) => setDishPrice(e.target.value)}
                        placeholder="Qiymət (₼)"
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0.1"
                        value={dishOrigPrice}
                        onChange={(e) => setDishOrigPrice(e.target.value)}
                        placeholder="Köhnə qiymət"
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <select
                        value={dishBadge}
                        onChange={(e) =>
                          setDishBadge(e.target.value as 'none' | 'bestseller' | 'popular' | 'new')
                        }
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                      >
                        <option value="none">Nişan yox</option>
                        <option value="bestseller">BestSeller</option>
                        <option value="popular">Populyar</option>
                        <option value="new">Yeni</option>
                      </select>
                    </div>

                    <ImageUploadField
                      label="Məhsul şəkli"
                      slotType="dish"
                      value={dishImage}
                      onChange={setDishImage}
                      getAuthToken={async () => (user ? user.getIdToken() : null)}
                      uploadImage={uploadPermanentImageToFirestore}
                      onError={onToast}
                    />

                    <button
                      type="submit"
                      disabled={savingMenu}
                      className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] disabled:opacity-60"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {savingMenu
                          ? 'Yadda saxlanır...'
                          : editingDishId
                            ? 'Dəyişiklikləri saxla'
                            : 'Menyuya əlavə et'}
                      </span>
                    </button>
                  </form>

                  {menuDishes.some((d) => Boolean(d.image)) && (
                    <button
                      type="button"
                      disabled={Boolean(batchMenuProgress)}
                      onClick={() => void handleBatchFixMenuImages()}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF66]/40 bg-[#D4AF66]/12 px-3 text-xs font-semibold text-[#E4C27A] transition-colors hover:bg-[#D4AF66] hover:text-[#11100E] disabled:opacity-60"
                    >
                      <Sparkles className={`h-4 w-4 ${batchMenuProgress ? 'animate-spin' : ''}`} />
                      <span>{batchMenuProgress || 'Mövcud menyu şəkillərini AI ilə 4:3 düzəlt'}</span>
                    </button>
                  )}

                  <div className="space-y-2">
                    {menuDishes.length === 0 ? (
                      <p className="rounded-2xl border border-[#D4AF66]/15 bg-[#15120F] p-4 text-center text-xs text-[#9F978A]">
                        Menyu hələ boşdur.
                      </p>
                    ) : (
                      menuDishes.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF66]/20 bg-[#15120F] p-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {item.image && (
                              <CloudThumb
                                src={item.image}
                                alt={item.name}
                                className="w-14 aspect-[4/3] shrink-0 rounded-lg object-cover border border-[#D4AF66]/20"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#F7F2E8]">
                                {item.name}
                              </p>
                              <p className="text-[10.5px] text-[#9F978A]">
                                {item.price.toFixed(2)}₼ · {item.category}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditDish(item)}
                              aria-label={`${item.name} düzəlt`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF66]/25 text-[#D4AF66]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteDish(item.id)}
                              aria-label={`${item.name} sil`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/25 text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : founderTab === 'sets' ? (
                <>
                  {(sets.some((s) => Boolean(s.image)) || campaigns.some((c) => Boolean(c.image))) && (
                    <button
                      type="button"
                      disabled={Boolean(batchStoreProgress)}
                      onClick={() => void handleBatchFixStorefrontImages()}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF66]/40 bg-[#D4AF66]/12 px-3 text-xs font-semibold text-[#E4C27A] transition-colors hover:bg-[#D4AF66] hover:text-[#11100E] disabled:opacity-60"
                    >
                      <Sparkles className={`h-4 w-4 ${batchStoreProgress ? 'animate-spin' : ''}`} />
                      <span>
                        {batchStoreProgress || 'Mövcud set və kampaniya şəkillərini AI ilə 4:3 düzəlt'}
                      </span>
                    </button>
                  )}
                  {renderSetsManagement()}
                </>
              ) : founderTab === 'campaigns' ? (
                <>
                  {(sets.some((s) => Boolean(s.image)) || campaigns.some((c) => Boolean(c.image))) && (
                    <button
                      type="button"
                      disabled={Boolean(batchStoreProgress)}
                      onClick={() => void handleBatchFixStorefrontImages()}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF66]/40 bg-[#D4AF66]/12 px-3 text-xs font-semibold text-[#E4C27A] transition-colors hover:bg-[#D4AF66] hover:text-[#11100E] disabled:opacity-60"
                    >
                      <Sparkles className={`h-4 w-4 ${batchStoreProgress ? 'animate-spin' : ''}`} />
                      <span>
                        {batchStoreProgress || 'Mövcud set və kampaniya şəkillərini AI ilə 4:3 düzəlt'}
                      </span>
                    </button>
                  )}
                  {renderCampaignsManagement()}
                </>
              ) : (
                <div className="space-y-3.5">
                  <form
                    onSubmit={handleSaveSiteSettings}
                    className="space-y-3 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Settings className="h-4 w-4 text-[#D4AF66]" />
                        <h2 className="text-xs font-semibold text-[#D4AF66]">
                          Sayt Məlumatları & Reklam Banneri
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSettingsDraft(DEFAULT_SITE_SETTINGS)}
                        className="text-[11px] text-[#9F978A] hover:text-[#F7F2E8]"
                      >
                        Varsayılana qaytar
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                          Sayt başlığı
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={settingsDraft.brandTitle}
                          onChange={(e) =>
                            setSettingsDraft((prev) => ({ ...prev, brandTitle: e.target.value }))
                          }
                          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                          Alt başlıq
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={settingsDraft.brandSubtitle}
                          onChange={(e) =>
                            setSettingsDraft((prev) => ({ ...prev, brandSubtitle: e.target.value }))
                          }
                          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                        WhatsApp sifariş nömrəsi (beynəlxalq formatda, məs: 994771872827)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={20}
                        value={settingsDraft.whatsappNumber}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            whatsappNumber: e.target.value.replace(/[^\d+\s]/g, ''),
                          }))
                        }
                        placeholder="994771872827"
                        className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                          Kampanyalar bölməsi adı
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={settingsDraft.campaignsTitle}
                          onChange={(e) =>
                            setSettingsDraft((prev) => ({
                              ...prev,
                              campaignsTitle: e.target.value,
                            }))
                          }
                          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                          Setlər bölməsi adı
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={settingsDraft.popularSetsTitle}
                          onChange={(e) =>
                            setSettingsDraft((prev) => ({
                              ...prev,
                              popularSetsTitle: e.target.value,
                            }))
                          }
                          className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] text-[#9F978A]">
                        Axtarış qutusu yazısı
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={settingsDraft.searchPlaceholder}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            searchPlaceholder: e.target.value,
                          }))
                        }
                        className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2 border-t border-[#D4AF66]/15 pt-2.5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#F7F2E8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.adEnabled}
                          onChange={(e) =>
                            setSettingsDraft((prev) => ({ ...prev, adEnabled: e.target.checked }))
                          }
                          className="accent-[#D4AF66]"
                        />
                        <span>Üst reklam bannerini göstər</span>
                      </label>

                      {settingsDraft.adEnabled && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              maxLength={24}
                              value={settingsDraft.adBrand}
                              onChange={(e) =>
                                setSettingsDraft((prev) => ({ ...prev, adBrand: e.target.value }))
                              }
                              placeholder="Marka"
                              className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                            />
                            <input
                              type="text"
                              maxLength={24}
                              value={settingsDraft.adSubBrand}
                              onChange={(e) =>
                                setSettingsDraft((prev) => ({ ...prev, adSubBrand: e.target.value }))
                              }
                              placeholder="Alt marka"
                              className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                            />
                            <input
                              type="text"
                              maxLength={20}
                              value={settingsDraft.adBadge}
                              onChange={(e) =>
                                setSettingsDraft((prev) => ({ ...prev, adBadge: e.target.value }))
                              }
                              placeholder="Etiket"
                              className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-2.5 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                            />
                          </div>

                          <input
                            type="text"
                            maxLength={140}
                            value={settingsDraft.adSubtitle}
                            onChange={(e) =>
                              setSettingsDraft((prev) => ({ ...prev, adSubtitle: e.target.value }))
                            }
                            placeholder="Reklam mətni"
                            className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                          />

                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={28}
                              value={settingsDraft.adCtaLabel}
                              onChange={(e) =>
                                setSettingsDraft((prev) => ({ ...prev, adCtaLabel: e.target.value }))
                              }
                              placeholder="Düymə yazısı"
                              className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                            />
                            <input
                              type="url"
                              maxLength={300}
                              value={settingsDraft.adUrl}
                              onChange={(e) =>
                                setSettingsDraft((prev) => ({ ...prev, adUrl: e.target.value }))
                              }
                              placeholder="https://..."
                              className="h-9 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] focus:border-[#D4AF66] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      <span>{savingSettings ? 'Yadda saxlanır...' : 'Sayt ayarlarını saxla'}</span>
                    </button>
                  </form>

                  <form
                    onSubmit={handleSaveAdminCredentials}
                    className="space-y-2.5 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 text-[#D4AF66]" />
                      <h2 className="text-xs font-semibold text-[#D4AF66]">
                        Admin Paneli Giriş Şifrəsini Təyin Et / Dəyiş
                      </h2>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#9F978A]">
                      Admin paneli üçün istifadəçi adı və şifrəni istədiyiniz vaxt buradan yarada və ya yeniləyə bilərsiniz.
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={64}
                        value={newAdminUser}
                        onChange={(e) => setNewAdminUser(e.target.value)}
                        placeholder="Yeni admin adı"
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={4}
                        maxLength={128}
                        value={newAdminPass}
                        onChange={(e) => setNewAdminPass(e.target.value)}
                        placeholder="Yeni şifrə"
                        className="h-9.5 rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAdminCreds}
                      className="flex h-9.5 w-full items-center justify-center gap-1.5 rounded-full border border-[#D4AF66]/45 bg-[#D4AF66]/15 text-xs font-semibold text-[#E4C27A] hover:bg-[#D4AF66] hover:text-[#11100E] disabled:opacity-60"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>
                        {savingAdminCreds ? 'Yenilənir...' : 'Admin giriş məlumatını yenilə'}
                      </span>
                    </button>
                  </form>
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* PANEL 2: ADMİN PANELİ (Username & Password) */
        <div className="space-y-3.5">
          {!isCampaignAdmin ? (
            <form
              onSubmit={handleCampaignAuthSubmit}
              className="space-y-3 rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-4"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#D4AF66]" />
                <h2 className="text-xs font-semibold text-[#F7F2E8]">
                  {!campStatusLoaded
                    ? 'Yüklənir...'
                    : campConfigured
                      ? 'Admin Panelinə Giriş'
                      : 'İlk Quraşdırma — Admin Hesabı'}
                </h2>
              </div>

              {!campConfigured && campStatusLoaded && (
                <p className="text-[11px] leading-relaxed text-[#9F978A]">
                  Bu hesab hələ yaradılmayıb. İstədiyiniz admin adını və şifrəsini daxil edib hesabı aktivləşdirin.
                </p>
              )}

              <input
                type="text"
                required
                minLength={3}
                maxLength={64}
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="Ad"
                className="h-10 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
              />

              <input
                type="password"
                required
                minLength={4}
                maxLength={128}
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Şifrə"
                className="h-10 w-full rounded-xl border border-[#D4AF66]/20 bg-[#0E0C0A] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
              />

              {campAuthError && <p className="text-[11px] text-red-400">{campAuthError}</p>}

              <button
                type="submit"
                disabled={campAuthBusy || !campStatusLoaded}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                <span>
                  {campAuthBusy
                    ? 'Yoxlanır...'
                    : campConfigured
                      ? 'Daxil ol'
                      : 'Hesabı yarat və daxil ol'}
                </span>
              </button>
            </form>
          ) : (
            <section className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#D4AF66]" />
                  <span className="text-xs font-semibold text-[#F7F2E8]">
                    {campaignUsername || 'Admin'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCampaignAuthChange(null, null);
                    onToast('Çıxış edildi');
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#D4AF66]/35 px-3 text-[11px] font-medium text-[#D4AF66] hover:bg-[#D4AF66] hover:text-[#11100E]"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Çıxış</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF66]/20 bg-[#15120F] p-1">
                <button
                  type="button"
                  onClick={() => setCampSubTab('sets')}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium ${
                    campSubTab === 'sets' ? 'bg-[#D4AF66] text-[#11100E] font-semibold' : 'text-[#9F978A]'
                  }`}
                >
                  <span>Setlər ({sets.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCampSubTab('campaigns')}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium ${
                    campSubTab === 'campaigns'
                      ? 'bg-[#D4AF66] text-[#11100E] font-semibold'
                      : 'text-[#9F978A]'
                  }`}
                >
                  <span>Kampaniyalar ({campaigns.length})</span>
                </button>
              </div>

              {(sets.some((s) => Boolean(s.image)) || campaigns.some((c) => Boolean(c.image))) && (
                <button
                  type="button"
                  disabled={Boolean(batchStoreProgress)}
                  onClick={() => void handleBatchFixStorefrontImages()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF66]/40 bg-[#D4AF66]/12 px-3 text-xs font-semibold text-[#E4C27A] transition-colors hover:bg-[#D4AF66] hover:text-[#11100E] disabled:opacity-60"
                >
                  <Sparkles className={`h-4 w-4 ${batchStoreProgress ? 'animate-spin' : ''}`} />
                  <span>
                    {batchStoreProgress || 'Mövcud set və kampaniya şəkillərini AI ilə 4:3 düzəlt'}
                  </span>
                </button>
              )}

              {campSubTab === 'sets' ? renderSetsManagement() : renderCampaignsManagement()}
            </section>
          )}
        </div>
      )}
    </main>
  );
};
