import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const FSMEDIA_PREFIX = 'fsmedia://';
const MAX_MEDIA_DATA_URL_LENGTH = 420_000;

const resolvedDataUrlCache = new Map<string, string>();
const pendingLookups = new Map<string, Promise<string | undefined>>();

export function isFirestoreMediaUrl(src?: string): boolean {
  return Boolean(src && src.trim().startsWith(FSMEDIA_PREFIX));
}

export function extractMediaId(src?: string): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed.startsWith(FSMEDIA_PREFIX)) return null;
  const id = trimmed.slice(FSMEDIA_PREFIX.length).trim();
  if (!id || id.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    return null;
  }
  return id;
}

export function getCachedMediaDataUrl(src?: string): string | undefined {
  const mediaId = extractMediaId(src);
  if (!mediaId) return undefined;
  return resolvedDataUrlCache.get(mediaId);
}

export async function resolveMediaUrl(src?: string): Promise<string | undefined> {
  if (!src) return undefined;
  const trimmed = src.trim();
  if (!trimmed) return undefined;
  if (!isFirestoreMediaUrl(trimmed)) return trimmed;

  const mediaId = extractMediaId(trimmed);
  if (!mediaId) return undefined;

  const cached = resolvedDataUrlCache.get(mediaId);
  if (cached) return cached;

  const existingPromise = pendingLookups.get(mediaId);
  if (existingPromise) return existingPromise;

  const lookupPromise = (async (): Promise<string | undefined> => {
    try {
      const snap = await getDoc(doc(db, 'media', mediaId));
      if (!snap.exists()) return undefined;
      const data = snap.data();
      const dataUrl = typeof data.dataUrl === 'string' ? data.dataUrl : undefined;
      if (dataUrl) {
        resolvedDataUrlCache.set(mediaId, dataUrl);
      }
      return dataUrl;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `media/${mediaId}`);
    } finally {
      pendingLookups.delete(mediaId);
    }
  })();

  pendingLookups.set(mediaId, lookupPromise);
  return lookupPromise;
}

export function useResolvedImageSrc(src?: string): string | undefined {
  const isCloudRef = isFirestoreMediaUrl(src);
  const cached = isCloudRef ? getCachedMediaDataUrl(src) : src;
  const [resolved, setResolved] = useState<string | undefined>(cached);

  useEffect(() => {
    if (!src) {
      setResolved(undefined);
      return;
    }
    if (!isFirestoreMediaUrl(src)) {
      setResolved(src);
      return;
    }

    const immediate = getCachedMediaDataUrl(src);
    if (immediate) {
      setResolved(immediate);
      return;
    }

    let cancelled = false;
    setResolved(undefined);
    void resolveMediaUrl(src)
      .then((nextUrl) => {
        if (!cancelled) {
          setResolved(nextUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolved(undefined);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  return resolved;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Şəkil emal üçün açıla bilmədi.'));
    img.src = src;
  });
}

function drawResizedCanvas(
  img: HTMLImageElement,
  maxW: number,
  maxH: number
): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width || maxW;
  const srcH = img.naturalHeight || img.height || maxH;
  const scale = Math.min(1, maxW / srcW, maxH / srcH);
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Şəkil sıxışdırıla bilmədi.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

async function compressToFirestoreDataUrl(
  inputDataUrl: string
): Promise<{ dataUrl: string; mimeType: 'image/webp' | 'image/jpeg' }> {
  const img = await loadHtmlImage(inputDataUrl);

  const attempts: Array<{
    maxW: number;
    maxH: number;
    mime: 'image/webp' | 'image/jpeg';
    quality: number;
  }> = [
    { maxW: 800, maxH: 600, mime: 'image/webp', quality: 0.82 },
    { maxW: 800, maxH: 600, mime: 'image/webp', quality: 0.68 },
    { maxW: 800, maxH: 600, mime: 'image/jpeg', quality: 0.8 },
    { maxW: 800, maxH: 600, mime: 'image/jpeg', quality: 0.65 },
    { maxW: 640, maxH: 480, mime: 'image/jpeg', quality: 0.62 },
    { maxW: 480, maxH: 360, mime: 'image/jpeg', quality: 0.58 },
  ];

  for (const step of attempts) {
    const canvas = drawResizedCanvas(img, step.maxW, step.maxH);
    const encoded = canvas.toDataURL(step.mime, step.quality);
    if (!encoded.startsWith(`data:${step.mime};base64,`)) {
      continue;
    }
    if (encoded.length <= MAX_MEDIA_DATA_URL_LENGTH) {
      return { dataUrl: encoded, mimeType: step.mime };
    }
  }

  throw new Error('Şəkil ölçüsü çox böyükdür. Daha kiçik şəkil seçin.');
}

export async function uploadPermanentImageToFirestore(dataUrl: string): Promise<string> {
  const compressed = await compressToFirestoreDataUrl(dataUrl);
  const mediaId = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    await setDoc(doc(db, 'media', mediaId), {
      dataUrl: compressed.dataUrl,
      mimeType: compressed.mimeType,
      createdAt: serverTimestamp(),
    });
    resolvedDataUrlCache.set(mediaId, compressed.dataUrl);
    return `${FSMEDIA_PREFIX}${mediaId}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `media/${mediaId}`);
  }
}
