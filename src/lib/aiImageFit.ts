import { isFirestoreMediaUrl, resolveMediaUrl } from './mediaStore';

export type ImageSlotType = 'dish' | 'set' | 'campaign';

export interface AiImageFitAnalysis {
  contentType: 'food_photo' | 'promo_poster';
  fitMode: 'smart_crop' | 'studio_frame';
  subjectBox: {
    ymin: number;
    xmin: number;
    ymax: number;
    xmax: number;
  };
  backgroundHex: string;
  accentHex: string;
  summaryAz: string;
}

export interface AiFittedResult {
  fittedDataUrl: string;
  summaryAz: string;
  fitMode: 'smart_crop' | 'studio_frame';
}

async function safeParseJson<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Şəkil yüklənə bilmədi.'));
    img.src = src;
  });
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(20, 17, 13, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) {
    return `rgba(20, 17, 13, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Local fallback analyzer when AI endpoint is slow/unavailable so image uploads never fail.
 * Samples image borders to choose matching studio color & preserves full subject in 4:3.
 */
function createLocalFallbackAnalysis(img: HTMLImageElement): AiImageFitAnalysis {
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const ratio = srcW / srcH;

  let backgroundHex = '#14110D';
  try {
    const sample = document.createElement('canvas');
    sample.width = 24;
    sample.height = 24;
    const sCtx = sample.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(img, 0, 0, 24, 24);
      const data = sCtx.getImageData(0, 0, 24, 24).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (let y = 0; y < 24; y += 1) {
        for (let x = 0; x < 24; x += 1) {
          if (x === 0 || x === 23 || y === 0 || y === 23) {
            const idx = (y * 24 + x) * 4;
            rSum += data[idx];
            gSum += data[idx + 1];
            bSum += data[idx + 2];
            count += 1;
          }
        }
      }
      if (count > 0) {
        backgroundHex = rgbToHex(rSum / count, gSum / count, bSum / count);
      }
    }
  } catch {
    backgroundHex = '#14110D';
  }

  const near4By3 = Math.abs(ratio - 4 / 3) <= 0.14;
  return {
    contentType: near4By3 ? 'food_photo' : 'promo_poster',
    fitMode: near4By3 ? 'smart_crop' : 'studio_frame',
    subjectBox: { ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 },
    backgroundHex,
    accentHex: '#D4AF66',
    summaryAz: 'Şəkil 4:3 çərçivəyə avtomatik uyğunlaşdırıldı',
  };
}

/**
 * All cards & list thumbnails across the menu, sets, campaigns, cart, and modal
 * use a unified 4:3 frame (960x720) so there are zero mixed square/rectangle rows.
 */
export function getTargetDimensions(_slotType?: ImageSlotType): { width: number; height: number } {
  return { width: 960, height: 720 };
}

export async function isImageAspect4By3(src: string): Promise<boolean> {
  try {
    const resolvedSrc = (await resolveMediaUrl(src)) || src;
    const img = await loadImageElement(resolvedSrc);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return false;
    return Math.abs(w / h - 4 / 3) <= 0.04;
  } catch {
    return false;
  }
}

function encodeCanvasUnderLimit(canvas: HTMLCanvasElement): string {
  let out = canvas.toDataURL('image/jpeg', 0.88);
  if (out.length > 1_800_000) {
    out = canvas.toDataURL('image/jpeg', 0.76);
  }
  return out;
}

function renderSeamlessEdgeExtension(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  drawX: number,
  drawY: number,
  drawW: number,
  drawH: number,
  analysis: AiImageFitAnalysis
) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  ctx.fillStyle = analysis.backgroundHex || '#14110D';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.save();
  const coverScale = Math.max(targetW / srcW, targetH / srcH) * 1.12;
  const coverW = srcW * coverScale;
  const coverH = srcH * coverScale;
  ctx.globalAlpha = 0.55;
  if ('filter' in ctx) {
    ctx.filter = 'blur(28px)';
  }
  ctx.drawImage(img, (targetW - coverW) / 2, (targetH - coverH) / 2, coverW, coverH);
  ctx.restore();

  const sampleBand = Math.max(4, Math.min(18, Math.round(Math.min(srcW, srcH) * 0.025)));

  if (drawX > 1) {
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'blur(18px)';
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(img, 0, 0, sampleBand, srcH, -24, drawY - 12, drawX + 36, drawH + 24);
    ctx.drawImage(
      img,
      Math.max(0, srcW - sampleBand),
      0,
      sampleBand,
      srcH,
      drawX + drawW - 12,
      drawY - 12,
      targetW - (drawX + drawW) + 36,
      drawH + 24
    );
    ctx.restore();
  }

  if (drawY > 1) {
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'blur(18px)';
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(img, 0, 0, srcW, sampleBand, drawX - 12, -24, drawW + 24, drawY + 36);
    ctx.drawImage(
      img,
      0,
      Math.max(0, srcH - sampleBand),
      srcW,
      sampleBand,
      drawX - 12,
      drawY + drawH - 12,
      drawW + 24,
      targetH - (drawY + drawH) + 36
    );
    ctx.restore();
  }

  const glow = ctx.createRadialGradient(
    targetW * 0.5,
    targetH * 0.5,
    targetW * 0.14,
    targetW * 0.5,
    targetH * 0.5,
    targetW * 0.78
  );
  glow.addColorStop(0, hexToRgba(analysis.accentHex || '#D4AF66', 0.08));
  glow.addColorStop(0.75, 'rgba(0, 0, 0, 0.08)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, targetW, targetH);

  const pieceCanvas = document.createElement('canvas');
  const pw = Math.max(1, Math.round(drawW));
  const ph = Math.max(1, Math.round(drawH));
  pieceCanvas.width = pw;
  pieceCanvas.height = ph;
  const pCtx = pieceCanvas.getContext('2d');
  if (pCtx) {
    pCtx.drawImage(img, 0, 0, pw, ph);

    if (drawX > 2) {
      const feather = Math.max(4, Math.min(14, Math.round(pw * 0.025)));
      pCtx.globalCompositeOperation = 'destination-in';
      const hMask = pCtx.createLinearGradient(0, 0, pw, 0);
      hMask.addColorStop(0, 'rgba(0,0,0,0)');
      hMask.addColorStop(feather / pw, 'rgba(0,0,0,1)');
      hMask.addColorStop(1 - feather / pw, 'rgba(0,0,0,1)');
      hMask.addColorStop(1, 'rgba(0,0,0,0)');
      pCtx.fillStyle = hMask;
      pCtx.fillRect(0, 0, pw, ph);
    }

    if (drawY > 2) {
      const featherY = Math.max(4, Math.min(14, Math.round(ph * 0.025)));
      pCtx.globalCompositeOperation = 'destination-in';
      const vMask = pCtx.createLinearGradient(0, 0, 0, ph);
      vMask.addColorStop(0, 'rgba(0,0,0,0)');
      vMask.addColorStop(featherY / ph, 'rgba(0,0,0,1)');
      vMask.addColorStop(1 - featherY / ph, 'rgba(0,0,0,1)');
      vMask.addColorStop(1, 'rgba(0,0,0,0)');
      pCtx.fillStyle = vMask;
      pCtx.fillRect(0, 0, pw, ph);
    }

    ctx.drawImage(pieceCanvas, drawX, drawY, drawW, drawH);
  } else {
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }
}

function renderFittedCanvas(
  img: HTMLImageElement,
  slotType: ImageSlotType,
  analysis: AiImageFitAnalysis
): { dataUrl: string; actualMode: 'smart_crop' | 'studio_frame' } {
  const { width: targetW, height: targetH } = getTargetDimensions(slotType);
  const targetRatio = targetW / targetH;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Şəkil emal edilə bilmədi.');
  }

  const sx = (analysis.subjectBox.xmin / 1000) * srcW;
  const sy = (analysis.subjectBox.ymin / 1000) * srcH;
  const sw = Math.max(1, ((analysis.subjectBox.xmax - analysis.subjectBox.xmin) / 1000) * srcW);
  const sh = Math.max(1, ((analysis.subjectBox.ymax - analysis.subjectBox.ymin) / 1000) * srcH);

  let useSmartCrop = analysis.fitMode === 'smart_crop' && analysis.contentType === 'food_photo';

  if (useSmartCrop) {
    const padSw = sw * 1.08;
    const padSh = sh * 1.08;
    let cropW = Math.max(padSw, padSh * targetRatio);
    let cropH = cropW / targetRatio;

    const maxCropW = Math.min(srcW, srcH * targetRatio);
    const maxCropH = maxCropW / targetRatio;

    if (cropW > maxCropW || cropH > maxCropH) {
      cropW = maxCropW;
      cropH = maxCropH;
    }

    if (cropW < sw * 0.88 || cropH < sh * 0.88) {
      useSmartCrop = false;
    } else {
      const centerX = sx + sw / 2;
      const centerY = sy + sh / 2;
      const cropX = Math.max(0, Math.min(srcW - cropW, centerX - cropW / 2));
      const cropY = Math.max(0, Math.min(srcH - cropH, centerY - cropH / 2));

      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
      return {
        dataUrl: encodeCanvasUnderLimit(canvas),
        actualMode: 'smart_crop',
      };
    }
  }

  const safeInset = analysis.contentType === 'promo_poster' ? 0.015 : 0;
  const availW = targetW * (1 - safeInset * 2);
  const availH = targetH * (1 - safeInset * 2);
  const containScale = Math.min(availW / srcW, availH / srcH);
  const drawW = srcW * containScale;
  const drawH = srcH * containScale;
  const drawX = (targetW - drawW) / 2;
  const drawY = (targetH - drawH) / 2;

  renderSeamlessEdgeExtension(
    ctx,
    img,
    targetW,
    targetH,
    drawX,
    drawY,
    drawW,
    drawH,
    analysis
  );

  return {
    dataUrl: encodeCanvasUnderLimit(canvas),
    actualMode: 'studio_frame',
  };
}

export async function uploadFittedImage(dataUrl: string, authToken: string): Promise<string> {
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ dataUrl }),
  });

  const data = await safeParseJson<{ url?: string; error?: string }>(res);
  if (res.status === 401 || res.status === 403) {
    throw new Error(data?.error || 'Şəkil yükləmək üçün panelə yenidən giriş edin.');
  }
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || `Şəkil yüklənmədi (${res.status}).`);
  }
  return data.url;
}

export async function fitImageWithAi(
  source: { dataUrl?: string; existingUrl?: string },
  slotType: ImageSlotType,
  authToken: string
): Promise<AiFittedResult> {
  const rawImgSrc = source.dataUrl || source.existingUrl;
  if (!rawImgSrc) {
    throw new Error('Şəkil mənbəyi tapılmadı.');
  }

  let effectiveDataUrl = source.dataUrl;
  let effectiveExistingUrl = source.existingUrl;
  if (!effectiveDataUrl && effectiveExistingUrl && isFirestoreMediaUrl(effectiveExistingUrl)) {
    const resolved = await resolveMediaUrl(effectiveExistingUrl);
    if (!resolved) {
      throw new Error('Şəkil yüklənə bilmədi.');
    }
    effectiveDataUrl = resolved;
    effectiveExistingUrl = undefined;
  }

  const imgSrc = effectiveDataUrl || effectiveExistingUrl;
  if (!imgSrc) {
    throw new Error('Şəkil mənbəyi tapılmadı.');
  }

  const img = await loadImageElement(imgSrc);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  let analysis: AiImageFitAnalysis | null = null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch('/api/ai/analyze-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        dataUrl: effectiveDataUrl,
        imageUrl: effectiveExistingUrl,
        slotType,
        naturalWidth,
        naturalHeight,
      }),
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      const authPayload = await safeParseJson<{ error?: string }>(res);
      throw new Error(authPayload?.error || 'Sessiya bitib, panelə yenidən giriş edin.');
    }

    if (res.ok) {
      const payload = await safeParseJson<{ analysis?: AiImageFitAnalysis }>(res);
      if (payload?.analysis) {
        analysis = payload.analysis;
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Sessiya bitib')) {
      throw err;
    }
    // Fall back to deterministic local 4:3 edge-extension fitter
  } finally {
    window.clearTimeout(timeoutId);
  }

  const resolvedAnalysis = analysis ?? createLocalFallbackAnalysis(img);
  const { dataUrl: fittedDataUrl, actualMode } = renderFittedCanvas(
    img,
    slotType,
    resolvedAnalysis
  );
  return {
    fittedDataUrl,
    summaryAz: resolvedAnalysis.summaryAz,
    fitMode: actualMode,
  };
}
