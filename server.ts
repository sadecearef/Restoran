import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_CAMPAIGNS,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SETS,
} from './src/lib/defaultStorefront';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface StoredMenuSet {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: 'setler';
  image?: string;
  tag?: string;
  badgeType?: 'bestseller' | 'popular' | 'new';
  isSet: true;
  isPopular: boolean;
}

interface StoredCampaign {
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

type StoredDishCategory =
  | 'toyuq-doneri'
  | 'et-doneri'
  | 'sorbalar'
  | 'ana-yemekler'
  | 'qarnirler'
  | 'serin-ickiler';

interface StoredMenuDish {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: StoredDishCategory;
  image?: string;
  tag?: string;
  badgeType?: 'bestseller' | 'popular' | 'new';
  isSet: false;
  isPopular: false;
}

interface AdminCredential {
  username: string;
  salt: string;
  hash: string;
}

interface SiteSettings {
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

const DEFAULT_SITE_SETTINGS: SiteSettings = {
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

interface StoreData {
  seedVersion?: number;
  campaignAdmin: AdminCredential | null;
  campaigns: StoredCampaign[];
  sets: StoredMenuSet[];
  menuItems?: StoredMenuDish[];
  settings?: Partial<SiteSettings>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!STORE_PATH.startsWith(DATA_DIR + path.sep) || !UPLOADS_DIR.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid storage path configuration');
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MENU_ADMIN_EMAIL = 'arefvozz@gmail.com';

// Read Firebase projectId for ID token audience/issuer verification (no IAM needed)
let FIREBASE_PROJECT_ID = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string };
  FIREBASE_PROJECT_ID = cfg.projectId ?? '';
} catch {
  FIREBASE_PROJECT_ID = '';
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!response.ok) {
    throw new Error('Failed to fetch Firebase public certificates');
  }
  const certs = (await response.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + 1000 * 60 * 60 };
  return certs;
}

async function verifyFirebaseMenuAdminToken(token: string): Promise<string | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const validSig = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!validSig) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !payload.exp ||
      payload.exp <= nowSec ||
      payload.email_verified !== true ||
      (payload.email ?? '').toLowerCase() !== MENU_ADMIN_EMAIL
    ) {
      return null;
    }
    return payload.email ?? null;
  } catch {
    return null;
  }
}

function resolveSiteSettings(partial?: Partial<SiteSettings>): SiteSettings {
  return {
    brandTitle: cleanString(partial?.brandTitle, 40) || DEFAULT_SITE_SETTINGS.brandTitle,
    brandSubtitle: cleanString(partial?.brandSubtitle, 40) || DEFAULT_SITE_SETTINGS.brandSubtitle,
    whatsappNumber:
      (partial?.whatsappNumber ?? '').replace(/\D/g, '').slice(0, 15) ||
      DEFAULT_SITE_SETTINGS.whatsappNumber,
    adEnabled: partial?.adEnabled !== undefined ? Boolean(partial.adEnabled) : DEFAULT_SITE_SETTINGS.adEnabled,
    adBrand: cleanString(partial?.adBrand, 24) || DEFAULT_SITE_SETTINGS.adBrand,
    adSubBrand: cleanString(partial?.adSubBrand, 24) || DEFAULT_SITE_SETTINGS.adSubBrand,
    adBadge: cleanString(partial?.adBadge, 20) || DEFAULT_SITE_SETTINGS.adBadge,
    adSubtitle: cleanString(partial?.adSubtitle, 140) || DEFAULT_SITE_SETTINGS.adSubtitle,
    adCtaLabel: cleanString(partial?.adCtaLabel, 28) || DEFAULT_SITE_SETTINGS.adCtaLabel,
    adUrl: sanitizeImageUrl(partial?.adUrl) || DEFAULT_SITE_SETTINGS.adUrl,
    searchPlaceholder: cleanString(partial?.searchPlaceholder, 80) || DEFAULT_SITE_SETTINGS.searchPlaceholder,
    campaignsTitle: cleanString(partial?.campaignsTitle, 40) || DEFAULT_SITE_SETTINGS.campaignsTitle,
    popularSetsTitle: cleanString(partial?.popularSetsTitle, 40) || DEFAULT_SITE_SETTINGS.popularSetsTitle,
  };
}

function createDefaultStoreData(): StoreData {
  return {
    seedVersion: 2,
    campaignAdmin: null,
    campaigns: DEFAULT_CAMPAIGNS.map((c) => ({ ...c })),
    sets: DEFAULT_SETS.map((s) => ({ ...s })),
    menuItems: DEFAULT_MENU_ITEMS.map((m) => ({ ...m })),
    settings: { ...DEFAULT_SITE_SETTINGS },
  };
}

function readStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return createDefaultStoreData();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const store: StoreData = {
      seedVersion: parsed.seedVersion ?? 1,
      campaignAdmin: parsed.campaignAdmin ?? null,
      campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : DEFAULT_CAMPAIGNS.map((c) => ({ ...c })),
      sets: Array.isArray(parsed.sets) ? parsed.sets : DEFAULT_SETS.map((s) => ({ ...s })),
      menuItems: Array.isArray(parsed.menuItems)
        ? parsed.menuItems
        : DEFAULT_MENU_ITEMS.map((m) => ({ ...m })),
      settings: resolveSiteSettings(parsed.settings),
    };

    if ((store.seedVersion ?? 1) < 2) {
      const existingIds = new Set(store.sets.map((s) => s.id));
      store.sets = store.sets.map((s) => {
        if (s.id.startsWith('set_aga_aile_') && s.name.startsWith('Ailə seti — ')) {
          return { ...s, name: s.name.replace(/^Ailə seti — /, ''), subtitle: s.subtitle || 'Ailə seti' };
        }
        if (s.id.startsWith('set_aga_dost_') && s.name.startsWith('Dostlar seti — ')) {
          return { ...s, name: s.name.replace(/^Dostlar seti — /, ''), subtitle: s.subtitle || 'Dostlar seti' };
        }
        return s;
      });
      for (const defSet of DEFAULT_SETS) {
        if (!existingIds.has(defSet.id)) {
          store.sets.push({ ...defSet });
        }
      }
      store.seedVersion = 2;
      writeStore(store);
    }

    return store;
  } catch {
    return createDefaultStoreData();
  }
}

function writeStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temporary store path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signSessionToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'campaign_set_admin',
      exp: Date.now() + TOKEN_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { sub: string; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqualText(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!parsed.sub || parsed.role !== 'campaign_set_admin' || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return { sub: parsed.sub, role: parsed.role };
  } catch {
    return null;
  }
}

function getEnvCredentials(): { username: string; password: string } | null {
  const username = (process.env.CAMPAIGN_ADMIN_USER ?? '').trim();
  const password = process.env.CAMPAIGN_ADMIN_PASS ?? '';
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    /^fsmedia:\/\/[a-zA-Z0-9_-]{1,128}$/.test(trimmed)
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function cleanString(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

interface AuthedRequest extends Request {
  adminUser?: string;
}

function requireCampaignAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Giriş tələb olunur.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sessiya etibarsızdır və ya vaxtı bitib.' });
    return;
  }
  req.adminUser = session.sub;
  next();
}

async function requireAnyAdmin(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.header('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Şəkil yükləmək üçün admin girişi tələb olunur.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const campaignSession = verifySessionToken(token);
  if (campaignSession) {
    req.adminUser = campaignSession.sub;
    next();
    return;
  }
  const firebaseEmail = await verifyFirebaseMenuAdminToken(token);
  if (firebaseEmail) {
    req.adminUser = firebaseEmail;
    next();
    return;
  }
  res.status(401).json({ error: 'Səlahiyyət yoxdur.' });
}

async function requireFounder(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.header('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Qurucu girişi tələb olunur.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const firebaseEmail = await verifyFirebaseMenuAdminToken(token);
  if (!firebaseEmail) {
    res.status(403).json({ error: 'Bu əməliyyat yalnız Qurucu hesabı üçündür.' });
    return;
  }
  req.adminUser = firebaseEmail;
  next();
}

async function startServer() {
  if (!fs.existsSync(STORE_PATH)) {
    writeStore(createDefaultStoreData());
  }
  const app = express();

  // Serve uploaded gallery images safely
  app.get('/uploads/:filename', (req, res) => {
    const filename = cleanString(req.params.filename, 80);
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  });

  // Upload image from file/gallery (protected for Qurucu or Admin)
  app.post('/api/upload', express.json({ limit: '4mb' }), requireAnyAdmin, (req, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Yalnız JPG, PNG və ya WEBP şəkil faylları dəstəklənir.' });
      return;
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > 2_500_000) {
      res.status(400).json({ error: 'Şəkil ölçüsü maksimum 2.5 MB ola bilər.' });
      return;
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const filename = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Etibarsız fayl yolu.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // Server-side Gemini AI image analysis for automatic slot fitting
  app.post('/api/ai/analyze-image', express.json({ limit: '3mb' }), requireAnyAdmin, async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI xidməti hazırda əlçatan deyil. GEMINI_API_KEY təyin olunmayıb.',
      });
      return;
    }

    const slotTypeRaw = req.body?.slotType;
    const slotType =
      slotTypeRaw === 'dish' || slotTypeRaw === 'set' || slotTypeRaw === 'campaign'
        ? slotTypeRaw
        : 'dish';
    const targetAspect = '4:3 (horizontal card)';
    const naturalWidth = Number(req.body?.naturalWidth) || 0;
    const naturalHeight = Number(req.body?.naturalHeight) || 0;

    let mimeType = 'image/jpeg';
    let base64Data = '';

    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

    if (dataUrl) {
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Yalnız JPG, PNG və ya WEBP şəkillər analiz edilə bilər.' });
        return;
      }
      mimeType = match[1] === 'jpg' ? 'image/jpeg' : `image/${match[1]}`;
      base64Data = match[2];
    } else if (imageUrl.startsWith('/uploads/')) {
      const filename = cleanString(imageUrl.slice('/uploads/'.length), 80);
      if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
        res.status(400).json({ error: 'Etibarsız şəkil ünvanı.' });
        return;
      }
      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Şəkil faylı tapılmadı.' });
        return;
      }
      const ext = path.extname(filename).toLowerCase();
      mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      base64Data = fs.readFileSync(targetPath).toString('base64');
    } else {
      res.status(400).json({ error: 'Şəkil məlumatı göndərilməyib.' });
      return;
    }

    const promptText = `You are a precision layout & photo-framing AI for a luxury dark-gold restaurant menu app.
Analyze this uploaded image for a "${slotType}" slot whose target container aspect ratio is ${targetAspect}.
Original pixel size: ${naturalWidth}x${naturalHeight}.

Decide how to fit this image so it NEVER overflows, NEVER crops important food or text, and has NO ugly mismatched gaps:
1. contentType:
   - "promo_poster" if the image contains promotional text, price tags, menu lists, phone numbers, logos, collages, or graphic borders near edges.
   - "food_photo" if it is a clean photograph of food/drink without text banners that would be harmed by smart cropping.
2. fitMode:
   - Use "studio_frame" whenever contentType is "promo_poster", OR when cropping to ${targetAspect} would cut off part of the dish/drink/packaging. "studio_frame" keeps 100% of the subject/text intact and blends it smoothly into a matching studio backdrop of ratio ${targetAspect}.
   - Use "smart_crop" when contentType is "food_photo" AND the main dish can be cleanly centered and zoomed into ${targetAspect} without cutting off any essential part of the plate/food.
3. subjectBox: Normalized 0..1000 bounding box [ymin, xmin, ymax, xmax] tightly enclosing the main dish (for food_photo) or full poster content (for promo_poster).
4. backgroundHex: Dominant outer edge/backdrop hex color (#RRGGBB) matching the image edges so studio framing blends seamlessly.
5. accentHex: Warm accent hex color (#RRGGBB) from the food/poster lighting (fallback #D4AF66).
6. summaryAz: Very short Azerbaijani description (3-6 words) of the adjustment, e.g. "Poster tam çərçivəyə uyğunlaşdırıldı" or "Yemək mərkəzə tam oturduldu".`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              contentType: {
                type: Type.STRING,
                description: "'food_photo' or 'promo_poster'",
              },
              fitMode: {
                type: Type.STRING,
                description: "'smart_crop' or 'studio_frame'",
              },
              subjectBox: {
                type: Type.OBJECT,
                properties: {
                  ymin: { type: Type.INTEGER },
                  xmin: { type: Type.INTEGER },
                  ymax: { type: Type.INTEGER },
                  xmax: { type: Type.INTEGER },
                },
                required: ['ymin', 'xmin', 'ymax', 'xmax'],
              },
              backgroundHex: {
                type: Type.STRING,
                description: 'Hex color like #1A140E',
              },
              accentHex: {
                type: Type.STRING,
                description: 'Hex color like #D4AF66',
              },
              summaryAz: {
                type: Type.STRING,
                description: 'Short Azerbaijani status text',
              },
            },
            required: ['contentType', 'fitMode', 'subjectBox', 'backgroundHex', 'accentHex', 'summaryAz'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI cavab qaytarmadı.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        contentType?: string;
        fitMode?: string;
        subjectBox?: { ymin?: number; xmin?: number; ymax?: number; xmax?: number };
        backgroundHex?: string;
        accentHex?: string;
        summaryAz?: string;
      };

      const sanitizeHex = (val: unknown, fallback: string) =>
        typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val.trim()) ? val.trim() : fallback;

      const clampBox = (n: unknown, def: number) => {
        const num = Number(n);
        if (!Number.isFinite(num)) return def;
        return Math.max(0, Math.min(1000, Math.round(num)));
      };

      const ymin = clampBox(parsed.subjectBox?.ymin, 0);
      const xmin = clampBox(parsed.subjectBox?.xmin, 0);
      const ymax = Math.max(ymin + 50, clampBox(parsed.subjectBox?.ymax, 1000));
      const xmax = Math.max(xmin + 50, clampBox(parsed.subjectBox?.xmax, 1000));

      res.json({
        analysis: {
          contentType: parsed.contentType === 'promo_poster' ? 'promo_poster' : 'food_photo',
          fitMode: parsed.fitMode === 'smart_crop' ? 'smart_crop' : 'studio_frame',
          subjectBox: {
            ymin,
            xmin,
            ymax: Math.min(1000, ymax),
            xmax: Math.min(1000, xmax),
          },
          backgroundHex: sanitizeHex(parsed.backgroundHex, '#14110D'),
          accentHex: sanitizeHex(parsed.accentHex, '#D4AF66'),
          summaryAz: cleanString(parsed.summaryAz, 80) || 'Şəkil yerinə uyğunlaşdırıldı',
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI analiz zamanı xəta baş verdi.';
      res.status(502).json({ error: msg });
    }
  });

  app.use(express.json({ limit: '256kb' }));

  // Public Storefront data for campaigns, combo sets, menu items, and site settings
  app.get('/api/storefront', (_req, res) => {
    const store = readStore();
    res.json({
      campaigns: store.campaigns,
      sets: store.sets,
      menuItems: store.menuItems ?? [],
      settings: resolveSiteSettings(store.settings),
    });
  });

  const validDishCategories = new Set<StoredDishCategory>([
    'toyuq-doneri',
    'et-doneri',
    'sorbalar',
    'ana-yemekler',
    'qarnirler',
    'serin-ickiler',
  ]);

  // Founder-only: update or remove seeded/storefront menu dishes
  app.put('/api/founder/menu/:id', requireFounder, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const name = cleanString(req.body?.name, 80);
    const price = Number(req.body?.price);
    const catRaw = cleanString(req.body?.category, 40) as StoredDishCategory;
    if (!targetId || !name || !Number.isFinite(price) || price <= 0 || price > 10000 || !validDishCategories.has(catRaw)) {
      res.status(400).json({ error: 'Məlumatlar düzgün deyil.' });
      return;
    }

    const store = readStore();
    const list = store.menuItems ?? [];
    const index = list.findIndex((item) => item.id === targetId);
    if (index === -1) {
      res.status(404).json({ error: 'Məhsul tapılmadı.' });
      return;
    }

    const origRaw = req.body?.originalPrice;
    const originalPrice =
      origRaw !== undefined && origRaw !== null && Number.isFinite(Number(origRaw)) && Number(origRaw) > 0
        ? Number(Number(origRaw).toFixed(2))
        : undefined;
    const badgeRaw = req.body?.badgeType;
    const badgeType =
      badgeRaw === 'bestseller' || badgeRaw === 'popular' || badgeRaw === 'new' ? badgeRaw : undefined;

    const updated: StoredMenuDish = {
      id: targetId,
      name,
      subtitle: cleanString(req.body?.subtitle, 100) || undefined,
      description: cleanString(req.body?.description, 300),
      price: Number(price.toFixed(2)),
      originalPrice,
      category: catRaw,
      image: sanitizeImageUrl(req.body?.image),
      tag: cleanString(req.body?.tag, 30) || undefined,
      badgeType,
      isSet: false,
      isPopular: false,
    };

    list[index] = updated;
    store.menuItems = list;
    writeStore(store);
    res.json({ item: updated });
  });

  app.delete('/api/founder/menu/:id', requireFounder, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const store = readStore();
    const list = store.menuItems ?? [];
    const next = list.filter((item) => item.id !== targetId);
    if (next.length === list.length) {
      res.status(404).json({ error: 'Məhsul tapılmadı.' });
      return;
    }
    store.menuItems = next;
    writeStore(store);
    res.json({ ok: true });
  });

  // Founder-only: update global site branding, WhatsApp, ad banner & labels
  app.put('/api/founder/settings', requireFounder, (req, res) => {
    const incoming = (req.body ?? {}) as Partial<SiteSettings>;
    const rawPhone = typeof incoming.whatsappNumber === 'string' ? incoming.whatsappNumber.replace(/\D/g, '') : '';
    if (rawPhone && (rawPhone.length < 9 || rawPhone.length > 15)) {
      res.status(400).json({ error: 'WhatsApp nömrəsi düzgün deyil (məs. 994771872827).' });
      return;
    }

    const store = readStore();
    const nextSettings = resolveSiteSettings({
      ...store.settings,
      ...incoming,
      whatsappNumber: rawPhone || store.settings?.whatsappNumber || DEFAULT_SITE_SETTINGS.whatsappNumber,
    });
    store.settings = nextSettings;
    writeStore(store);
    res.json({ settings: nextSettings });
  });

  // Founder-only: create or reset Campaign & Set Admin login credentials
  app.post('/api/founder/admin-credentials', requireFounder, (req, res) => {
    const username = cleanString(req.body?.username, 64);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (username.length < 3 || password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Admin adı minimum 3, şifrə minimum 4 simvol olmalıdır.' });
      return;
    }

    const store = readStore();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    store.campaignAdmin = { username, salt, hash };
    writeStore(store);
    res.json({ ok: true, username });
  });

  // Check whether Campaign & Set Admin credentials exist (env or claimed)
  app.get('/api/campaign-admin/status', (_req, res) => {
    const envCreds = getEnvCredentials();
    const store = readStore();
    res.json({
      configured: Boolean(envCreds || store.campaignAdmin),
    });
  });

  // One-time claim when env vars are not configured yet
  app.post('/api/campaign-admin/claim', (req, res) => {
    const envCreds = getEnvCredentials();
    if (envCreds) {
      res.status(409).json({ error: 'Admin hesabı artıq konfiqurasiya olunub.' });
      return;
    }

    const store = readStore();
    if (store.campaignAdmin) {
      res.status(409).json({ error: 'Admin hesabı artıq yaradılıb.' });
      return;
    }

    const username = cleanString(req.body?.username, 64);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (username.length < 3 || password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Ad minimum 3, şifrə minimum 4 simvol olmalıdır.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    store.campaignAdmin = { username, salt, hash };
    writeStore(store);

    const token = signSessionToken(username);
    res.status(201).json({ token, username });
  });

  // Login with username & password
  app.post('/api/campaign-admin/login', (req, res) => {
    const username = cleanString(req.body?.username, 64);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Ad və şifrə daxil edin.' });
      return;
    }

    const envCreds = getEnvCredentials();
    if (envCreds) {
      const okUser = safeEqualText(username, envCreds.username);
      const okPass = safeEqualText(password, envCreds.password);
      if (!okUser || !okPass) {
        res.status(401).json({ error: 'Ad və ya şifrə yanlışdır.' });
        return;
      }
      res.json({ token: signSessionToken(envCreds.username), username: envCreds.username });
      return;
    }

    const store = readStore();
    if (!store.campaignAdmin) {
      res.status(400).json({ error: 'Əvvəlcə admin hesabını yaradın.' });
      return;
    }

    const candidateHash = hashPassword(password, store.campaignAdmin.salt);
    const okUser = safeEqualText(username, store.campaignAdmin.username);
    const okPass = safeEqualText(candidateHash, store.campaignAdmin.hash);
    if (!okUser || !okPass) {
      res.status(401).json({ error: 'Ad və ya şifrə yanlışdır.' });
      return;
    }

    res.json({
      token: signSessionToken(store.campaignAdmin.username),
      username: store.campaignAdmin.username,
    });
  });

  app.get('/api/campaign-admin/me', requireCampaignAdmin, (req: AuthedRequest, res) => {
    res.json({ username: req.adminUser });
  });

  // Sets CRUD (accessible to both Admin Panel and Founder Panel)
  app.post('/api/sets', requireAnyAdmin, (req, res) => {
    const name = cleanString(req.body?.name, 80);
    const price = Number(req.body?.price);
    if (!name || !Number.isFinite(price) || price <= 0 || price > 10000) {
      res.status(400).json({ error: 'Ad və düzgün qiymət daxil edin.' });
      return;
    }

    const originalPriceRaw = req.body?.originalPrice;
    const originalPrice =
      originalPriceRaw !== undefined &&
      originalPriceRaw !== null &&
      Number.isFinite(Number(originalPriceRaw)) &&
      Number(originalPriceRaw) > 0
        ? Number(Number(originalPriceRaw).toFixed(2))
        : undefined;

    const badgeRaw = req.body?.badgeType;
    const badgeType =
      badgeRaw === 'bestseller' || badgeRaw === 'popular' || badgeRaw === 'new'
        ? badgeRaw
        : undefined;

    const newSet: StoredMenuSet = {
      id: `set_${crypto.randomBytes(6).toString('hex')}`,
      name,
      subtitle: cleanString(req.body?.subtitle, 100) || undefined,
      description: cleanString(req.body?.description, 300),
      price: Number(price.toFixed(2)),
      originalPrice,
      category: 'setler',
      image: sanitizeImageUrl(req.body?.image),
      tag: cleanString(req.body?.tag, 30) || undefined,
      badgeType,
      isSet: true,
      isPopular: Boolean(req.body?.isPopular),
    };

    const store = readStore();
    store.sets.unshift(newSet);
    writeStore(store);
    res.status(201).json({ set: newSet });
  });

  app.put('/api/sets/:id', requireAnyAdmin, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const name = cleanString(req.body?.name, 80);
    const price = Number(req.body?.price);
    if (!targetId || !name || !Number.isFinite(price) || price <= 0 || price > 10000) {
      res.status(400).json({ error: 'Məlumatlar düzgün deyil.' });
      return;
    }

    const store = readStore();
    const index = store.sets.findIndex((s) => s.id === targetId);
    if (index === -1) {
      res.status(404).json({ error: 'Set tapılmadı.' });
      return;
    }

    const originalPriceRaw = req.body?.originalPrice;
    const originalPrice =
      originalPriceRaw !== undefined &&
      originalPriceRaw !== null &&
      Number.isFinite(Number(originalPriceRaw)) &&
      Number(originalPriceRaw) > 0
        ? Number(Number(originalPriceRaw).toFixed(2))
        : undefined;

    const badgeRaw = req.body?.badgeType;
    const badgeType =
      badgeRaw === 'bestseller' || badgeRaw === 'popular' || badgeRaw === 'new'
        ? badgeRaw
        : undefined;

    const updated: StoredMenuSet = {
      id: targetId,
      name,
      subtitle: cleanString(req.body?.subtitle, 100) || undefined,
      description: cleanString(req.body?.description, 300),
      price: Number(price.toFixed(2)),
      originalPrice,
      category: 'setler',
      image: sanitizeImageUrl(req.body?.image),
      tag: cleanString(req.body?.tag, 30) || undefined,
      badgeType,
      isSet: true,
      isPopular: Boolean(req.body?.isPopular),
    };

    store.sets[index] = updated;
    writeStore(store);
    res.json({ set: updated });
  });

  app.delete('/api/sets/:id', requireAnyAdmin, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const store = readStore();
    const nextSets = store.sets.filter((s) => s.id !== targetId);
    if (nextSets.length === store.sets.length) {
      res.status(404).json({ error: 'Set tapılmadı.' });
      return;
    }
    store.sets = nextSets;
    writeStore(store);
    res.json({ ok: true });
  });

  // Campaigns CRUD (accessible to both Admin Panel and Founder Panel)
  app.post('/api/campaigns', requireAnyAdmin, (req, res) => {
    const title = cleanString(req.body?.title, 80);
    const highlightValue = cleanString(req.body?.highlightValue, 20);
    if (!title || !highlightValue) {
      res.status(400).json({ error: 'Kampaniya başlığı və yeni qiymət vacibdir.' });
      return;
    }

    const newCamp: StoredCampaign = {
      id: `camp_${crypto.randomBytes(6).toString('hex')}`,
      kicker: cleanString(req.body?.kicker, 80) || undefined,
      title,
      highlightTop: cleanString(req.body?.highlightTop, 80) || undefined,
      highlightValue,
      highlightSuffix: cleanString(req.body?.highlightSuffix, 40) || undefined,
      ctaLabel: cleanString(req.body?.ctaLabel, 40) || 'İndi sifariş et',
      image: sanitizeImageUrl(req.body?.image),
      linkedItemId: cleanString(req.body?.linkedItemId, 128) || undefined,
    };

    const store = readStore();
    store.campaigns.unshift(newCamp);
    writeStore(store);
    res.status(201).json({ campaign: newCamp });
  });

  app.put('/api/campaigns/:id', requireAnyAdmin, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const title = cleanString(req.body?.title, 80);
    const highlightValue = cleanString(req.body?.highlightValue, 20);
    if (!targetId || !title || !highlightValue) {
      res.status(400).json({ error: 'Məlumatlar düzgün deyil.' });
      return;
    }

    const store = readStore();
    const index = store.campaigns.findIndex((c) => c.id === targetId);
    if (index === -1) {
      res.status(404).json({ error: 'Kampaniya tapılmadı.' });
      return;
    }

    const updated: StoredCampaign = {
      id: targetId,
      kicker: cleanString(req.body?.kicker, 80) || undefined,
      title,
      highlightTop: cleanString(req.body?.highlightTop, 80) || undefined,
      highlightValue,
      highlightSuffix: cleanString(req.body?.highlightSuffix, 40) || undefined,
      ctaLabel: cleanString(req.body?.ctaLabel, 40) || 'İndi sifariş et',
      image: sanitizeImageUrl(req.body?.image),
      linkedItemId: cleanString(req.body?.linkedItemId, 128) || undefined,
    };

    store.campaigns[index] = updated;
    writeStore(store);
    res.json({ campaign: updated });
  });

  app.delete('/api/campaigns/:id', requireAnyAdmin, (req, res) => {
    const targetId = cleanString(req.params.id, 64);
    const store = readStore();
    const nextCamps = store.campaigns.filter((c) => c.id !== targetId);
    if (nextCamps.length === store.campaigns.length) {
      res.status(404).json({ error: 'Kampaniya tapılmadı.' });
      return;
    }
    store.campaigns = nextCamps;
    writeStore(store);
    res.json({ ok: true });
  });

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
