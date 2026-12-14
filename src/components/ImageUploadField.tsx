import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { fitImageWithAi, ImageSlotType, uploadFittedImage } from '../lib/aiImageFit';
import { useResolvedImageSrc } from '../lib/mediaStore';

interface ImageUploadFieldProps {
  label: string;
  slotType: ImageSlotType;
  value: string;
  onChange: (nextUrl: string) => void;
  getAuthToken: () => Promise<string | null>;
  uploadImage?: (dataUrl: string) => Promise<string>;
  onError: (msg: string) => void;
}

function drawNormalizedJpeg(img: HTMLImageElement): string {
  const maxSide = 1200;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (!width || !height) {
    throw new Error('Düzgün şəkil ölçüsü oxuna bilmədi.');
  }

  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Şəkil emal edilə bilmədi.');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function readViaFileReader(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fayl oxuna bilmədi.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Şəkil məlumatı boşdur.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Düzgün şəkil faylı seçin.'));
      img.onload = () => {
        try {
          resolve(drawNormalizedJpeg(img));
        } catch (err) {
          reject(err);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

async function readAndNormalizeImage(file: File): Promise<string> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Düzgün şəkil faylı seçin.'));
        img.onload = () => {
          try {
            resolve(drawNormalizedJpeg(img));
          } catch (err) {
            reject(err);
          }
        };
        img.src = objectUrl;
      });
    } catch {
      return readViaFileReader(file);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  return readViaFileReader(file);
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  slotType,
  value,
  onChange,
  getAuthToken,
  uploadImage,
  onError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [statusPhase, setStatusPhase] = useState<'idle' | 'ai' | 'upload'>('idle');
  const [aiNote, setAiNote] = useState<string | null>(null);
  const resolvedPreviewUrl = useResolvedImageSrc(value);

  const busy = statusPhase !== 'idle';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const looksLikeImage =
      !file.type ||
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
    if (!looksLikeImage) {
      onError('Zəhmət olmasa yalnız şəkil faylı seçin.');
      return;
    }

    setAiNote(null);
    setStatusPhase('ai');
    try {
      const token = await getAuthToken();
      if (!token && !uploadImage) {
        onError('Şəkil yükləmək üçün əvvəlcə giriş edin.');
        return;
      }

      const rawDataUrl = await readAndNormalizeImage(file);
      const fitted = await fitImageWithAi({ dataUrl: rawDataUrl }, slotType, token || '');

      setStatusPhase('upload');
      const uploadedUrl = uploadImage
        ? await uploadImage(fitted.fittedDataUrl)
        : await uploadFittedImage(fitted.fittedDataUrl, token || '');
      onChange(uploadedUrl);
      setAiNote(fitted.summaryAz);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Şəkil yüklənməsi zamanı xəta baş verdi.');
    } finally {
      setStatusPhase('idle');
    }
  };

  const handleRefitExisting = async () => {
    if (!value || busy) return;
    setAiNote(null);
    setStatusPhase('ai');
    try {
      const token = await getAuthToken();
      if (!token && !uploadImage) {
        onError('Düzəliş etmək üçün əvvəlcə giriş edin.');
        return;
      }

      const fitted = await fitImageWithAi({ existingUrl: value }, slotType, token || '');
      setStatusPhase('upload');
      const uploadedUrl = uploadImage
        ? await uploadImage(fitted.fittedDataUrl)
        : await uploadFittedImage(fitted.fittedDataUrl, token || '');
      onChange(uploadedUrl);
      setAiNote(fitted.summaryAz);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'AI uyğunlaşdırma zamanı xəta baş verdi.');
    } finally {
      setStatusPhase('idle');
    }
  };

  const previewClass = 'w-20 aspect-[4/3] shrink-0 rounded-lg object-cover border border-[#D4AF66]/25';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] font-medium text-[#B8AF9F]">{label}</p>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#D4AF66]">
          <Sparkles className="h-3 w-3" />
          <span>AI avtomatik ölçü</span>
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {value ? (
        <div className="space-y-1.5 rounded-xl border border-[#D4AF66]/25 bg-[#0E0C0A] p-2">
          <div className="flex items-center gap-2.5">
            {resolvedPreviewUrl ? (
              <img src={resolvedPreviewUrl} alt={label} className={previewClass} />
            ) : (
              <div className="w-20 aspect-[4/3] shrink-0 rounded-lg border border-[#D4AF66]/25 bg-[#171410] animate-pulse" />
            )}
            <div className="flex flex-1 flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRefitExisting()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4AF66]/45 bg-[#D4AF66]/15 px-2.5 text-[11px] font-semibold text-[#E4C27A] hover:bg-[#D4AF66] hover:text-[#11100E] transition-colors disabled:opacity-60"
              >
                <Sparkles className={`h-3 w-3 ${statusPhase === 'ai' ? 'animate-spin' : ''}`} />
                <span>{statusPhase === 'ai' ? 'AI düzəldir...' : 'AI düzəlt'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4AF66]/30 bg-[#171410] px-2.5 text-[11px] font-medium text-[#D4AF66] hover:bg-[#D4AF66] hover:text-[#11100E] transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${statusPhase === 'upload' ? 'animate-spin' : ''}`} />
                <span>{statusPhase === 'upload' ? 'Yüklənir...' : 'Dəyiş'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setAiNote(null);
                  onChange('');
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-400/25 bg-[#171410] px-2.5 text-[11px] font-medium text-red-400 hover:bg-red-500/15 transition-colors disabled:opacity-60"
              >
                <Trash2 className="h-3 w-3" />
                <span>Sil</span>
              </button>
            </div>
          </div>

          {aiNote && (
            <p className="flex items-center gap-1 px-0.5 text-[10.5px] font-medium text-[#E4C27A]">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>{aiNote}</span>
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex h-16 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4AF66]/35 bg-[#0E0C0A] px-3 text-xs font-medium text-[#D4AF66] transition-colors hover:border-[#D4AF66]/70 hover:bg-[#171410] disabled:opacity-60"
        >
          {statusPhase === 'ai' ? (
            <>
              <Sparkles className="h-4 w-4 animate-spin" />
              <span>Yapay zəka şəkli yerinə uyğunlaşdırır...</span>
            </>
          ) : statusPhase === 'upload' ? (
            <>
              <UploadCloud className="h-4 w-4 animate-pulse" />
              <span>Yüklənir...</span>
            </>
          ) : (
            <>
              <ImagePlus className="h-4 w-4" />
              <span>Qalereyadan seç (AI avtomatik düzəldir)</span>
            </>
          )}
        </button>
      )}
    </div>
  );
};
