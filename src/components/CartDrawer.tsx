import React, { useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { formatWhatsappDisplay } from '../lib/siteSettings';
import { CartItem, GpsCoords, PaymentMethod, PlacedOrder } from '../types';
import { DishVisual } from './DishVisual';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  whatsappNumber?: string;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onOrderConfirmed: (order: PlacedOrder) => void;
}

type OrderMode = 'delivery' | 'takeaway';

const DEFAULT_WHATSAPP_NUMBER = '994771872827'; // 077 187 28 27

function buildWhatsAppUrl(params: {
  whatsappNumber: string;
  orderId: string;
  modeLabel: string;
  paymentMethod: PaymentMethod;
  customerName: string;
  address: string;
  building: string;
  block: string;
  floor: string;
  apartment: string;
  gps: GpsCoords | null;
  note: string;
  items: CartItem[];
  total: number;
}): string {
  const itemLines = params.items.map((entry) => {
    const opts = entry.selectedOptions
      ? ` (${Object.values(entry.selectedOptions).join(', ')})`
      : '';
    return `• ${entry.quantity}× ${entry.item.name}${opts} — ${(entry.item.price * entry.quantity).toFixed(2)}₼`;
  });

  const paymentLabel = params.paymentMethod === 'nagd' ? 'Nəğd' : 'Kart';
  const lines = [
    `🍽️ *Yeni Sifariş #${params.orderId}*`,
    '',
    ...itemLines,
    '',
    `💰 *Yekun məbləğ:* ${params.total.toFixed(2)}₼`,
    `📦 *Təhvil:* ${params.modeLabel}`,
    `💳 *Ödəniş üsulu:* ${paymentLabel}`,
    `👤 *Müştəri:* ${params.customerName}`,
  ];

  if (params.address) {
    lines.push(`📍 *Ünvan:* ${params.address}`);
  }

  const buildingParts: string[] = [];
  if (params.building) buildingParts.push(`Bina ${params.building}`);
  if (params.block) buildingParts.push(`Blok ${params.block}`);
  if (params.floor) buildingParts.push(`Mərtəbə ${params.floor}`);
  if (params.apartment) buildingParts.push(`Mənzil ${params.apartment}`);
  if (buildingParts.length > 0) {
    lines.push(`🏢 *Ünvan detalları:* ${buildingParts.join(', ')}`);
  }

  if (params.gps) {
    lines.push(
      `🛰️ *GPS Konum:* https://maps.google.com/?q=${params.gps.lat.toFixed(6)},${params.gps.lng.toFixed(6)}`
    );
  }
  if (params.note) {
    lines.push(`📝 *Qeyd:* ${params.note}`);
  }

  const cleanPhone = params.whatsappNumber.replace(/\D/g, '') || DEFAULT_WHATSAPP_NUMBER;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  whatsappNumber = DEFAULT_WHATSAPP_NUMBER,
  onUpdateQty,
  onRemoveItem,
  onOrderConfirmed,
}) => {
  const [orderMode, setOrderMode] = useState<OrderMode>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('nagd');
  const [customerName, setCustomerName] = useState('');
  const [address, setAddress] = useState('');
  const [building, setBuilding] = useState('');
  const [block, setBlock] = useState('');
  const [floor, setFloor] = useState('');
  const [apartment, setApartment] = useState('');
  const [gps, setGps] = useState<GpsCoords | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<PlacedOrder | null>(null);

  if (!isOpen) return null;

  const formattedWhatsapp = formatWhatsappDisplay(whatsappNumber);
  const subtotal = items.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const totalCount = items.reduce((sum, entry) => sum + entry.quantity, 0);

  const handleCaptureGps = () => {
    setGpsError(null);
    if (!('geolocation' in navigator)) {
      setGpsError('Cihazınız GPS konum dəstəkləmir.');
      return;
    }

    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGps({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGpsBusy(false);
      },
      () => {
        setGpsBusy(false);
        setGpsError('Konum icazəsi verilmədi. Zəhmət olmasa ünvanı əl ilə yazın.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (items.length === 0) return;

    const cleanName = customerName.trim().slice(0, 80);
    const cleanAddress = address.trim().slice(0, 200);
    const cleanBuilding = building.trim().slice(0, 20);
    const cleanBlock = block.trim().slice(0, 20);
    const cleanFloor = floor.trim().slice(0, 20);
    const cleanApartment = apartment.trim().slice(0, 20);
    const cleanNote = note.trim().slice(0, 200);

    if (!cleanName) {
      setFormError('Zəhmət olmasa adınızı daxil edin.');
      return;
    }

    if (orderMode === 'delivery' && !cleanAddress && !gps) {
      setFormError('Çatdırılma üçün ünvanı əl ilə yazın və ya GPS konum əlavə edin.');
      return;
    }

    const orderId = Math.random().toString(36).slice(2, 8).toUpperCase();
    const modeLabel = orderMode === 'delivery' ? 'Çatdırılma' : 'Al-apar';
    const itemsSummary = items
      .map((i) => `${i.quantity}× ${i.item.name}`)
      .join(', ')
      .slice(0, 500);

    const whatsappUrl = buildWhatsAppUrl({
      whatsappNumber,
      orderId,
      modeLabel,
      paymentMethod,
      customerName: cleanName,
      address: cleanAddress,
      building: cleanBuilding,
      block: cleanBlock,
      floor: cleanFloor,
      apartment: cleanApartment,
      gps,
      note: cleanNote,
      items,
      total: Number(subtotal.toFixed(2)),
    });

    const newOrder: PlacedOrder = {
      id: orderId,
      customerName: cleanName,
      address: cleanAddress || undefined,
      building: cleanBuilding || undefined,
      block: cleanBlock || undefined,
      floor: cleanFloor || undefined,
      apartment: cleanApartment || undefined,
      gps: gps ?? undefined,
      paymentMethod,
      note: cleanNote || undefined,
      modeLabel,
      itemsSummary,
      total: Number(subtotal.toFixed(2)),
      whatsappUrl,
      createdAtText: new Date().toLocaleTimeString('az-AZ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setConfirmedOrder(newOrder);
    onOrderConfirmed(newOrder);

    const link = document.createElement('a');
    link.href = whatsappUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setFormError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sifariş səbəti"
      onClick={handleClose}
    >
      <div
        className="flex h-full w-full max-w-[430px] flex-col border-l border-[#D4AF66]/25 bg-[#12100E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D4AF66]/15 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#D4AF66]" />
            <h2 className="font-display text-2xl font-semibold text-[#F7F2E8]">
              Səbət {totalCount > 0 && `(${totalCount})`}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Səbəti bağla"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4AF66]/20 bg-[#1B1713] text-[#D8CFC2] hover:border-[#D4AF66]/60 hover:text-[#D4AF66]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmedOrder !== null ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF66]/45 bg-[#D4AF66]/15 text-[#D4AF66]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="mt-5 font-display text-2xl font-semibold text-[#F7F2E8]">
              Sifariş Hazırdır
            </h3>
            <p className="mt-2 text-xs text-[#E4C27A]">
              Sifariş #{confirmedOrder.id} · {confirmedOrder.total.toFixed(2)}₼
            </p>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#9F978A]">
              Sifariş məlumatlarını WhatsApp ({formattedWhatsapp}) üzərindən göndərmək üçün aşağıdakı düyməyə toxunun.
            </p>

            <a
              href={confirmedOrder.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex h-11 w-full max-w-xs items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#25D366] to-[#1DA851] px-6 text-xs font-semibold text-[#0B190F] shadow-lg"
            >
              <span>WhatsApp ilə göndər ({formattedWhatsapp})</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={handleClose}
              className="mt-3 h-10 rounded-full border border-[#D4AF66]/35 px-7 text-xs font-medium text-[#D4AF66]"
            >
              Menyuya qayıt
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <ShoppingBag className="h-10 w-10 text-[#D4AF66]/50" />
            <h3 className="mt-3 font-display text-2xl font-semibold text-[#F7F2E8]">
              Səbətiniz boşdur
            </h3>
            <p className="mt-2 max-w-xs text-xs text-[#9F978A]">
              Menyudan və ya xüsusi təkliflərdən bəyəndiyiniz təamları səbətə əlavə edin.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-6 h-10 rounded-full border border-[#D4AF66]/40 px-6 text-xs font-medium text-[#D4AF66]"
            >
              Seçimlərə bax
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Items list */}
              <div className="space-y-2">
                {items.map((entry) => {
                  const optionSummary = entry.selectedOptions
                    ? Object.values(entry.selectedOptions).join(' · ')
                    : '';
                  return (
                    <div
                      key={entry.cartKey}
                      className="flex items-center gap-3 rounded-xl border border-[#D4AF66]/15 bg-[#181512] p-2.5"
                    >
                      <div className="w-16 aspect-[4/3] shrink-0 overflow-hidden rounded-lg">
                        <DishVisual item={entry.item} className="h-full w-full" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#F7F2E8]">
                          {entry.item.name}
                        </p>
                        {optionSummary && (
                          <p className="mt-0.5 truncate text-[10px] text-[#9F978A]">
                            {optionSummary}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-semibold text-[#E4C27A]">
                          {(entry.item.price * entry.quantity).toFixed(2)}₼
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.cartKey)}
                          aria-label={`${entry.item.name} sil`}
                          className="text-[#8E867B] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <div className="inline-flex h-7 items-center rounded-lg border border-[#D4AF66]/20 bg-[#100E0C]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.cartKey, -1)}
                            aria-label="Azalt"
                            className="flex h-7 w-6 items-center justify-center text-[#9F978A] hover:text-[#F7F2E8]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center text-xs text-[#F7F2E8]">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.cartKey, 1)}
                            aria-label="Artır"
                            className="flex h-7 w-6 items-center justify-center text-[#9F978A] hover:text-[#F7F2E8]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Delivery / Pickup Toggle */}
              <div>
                <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#D4AF66]">
                  Təhvil forması
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF66]/20 bg-[#181512] p-1">
                  {(
                    [
                      { id: 'delivery', label: 'Çatdırılma' },
                      { id: 'takeaway', label: 'Al-apar' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setOrderMode(mode.id)}
                      className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                        orderMode === mode.id
                          ? 'bg-[#D4AF66] text-[#11100E] font-semibold'
                          : 'text-[#9F978A] hover:text-[#F7F2E8]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Customer Name (No Phone Number) */}
              <div className="space-y-2.5">
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D4AF66]/70"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Adınız"
                    aria-label="Adınız"
                    className="h-10 w-full rounded-xl border border-[#D4AF66]/20 bg-[#181512] pl-9 pr-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                  />
                </div>

                {orderMode === 'delivery' && (
                  <div className="space-y-2 rounded-xl border border-[#D4AF66]/15 bg-[#161310] p-3">
                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#D4AF66]">
                      <Building2 className="h-3.5 w-3.5" />
                      <span>Çatdırılma Ünvanı</span>
                    </div>

                    <input
                      type="text"
                      maxLength={200}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ünvan (küçə, prospekt, nişangah)"
                      aria-label="Ünvan"
                      className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#100E0C] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                    />

                    {/* Bina, Blok, Mərtəbə, Mənzil */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <input
                        type="text"
                        maxLength={20}
                        value={building}
                        onChange={(e) => setBuilding(e.target.value)}
                        placeholder="Bina"
                        aria-label="Bina"
                        className="h-9 rounded-lg border border-[#D4AF66]/20 bg-[#100E0C] px-2 text-center text-[11px] text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={20}
                        value={block}
                        onChange={(e) => setBlock(e.target.value)}
                        placeholder="Blok"
                        aria-label="Blok"
                        className="h-9 rounded-lg border border-[#D4AF66]/20 bg-[#100E0C] px-2 text-center text-[11px] text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={20}
                        value={floor}
                        onChange={(e) => setFloor(e.target.value)}
                        placeholder="Mərtəbə"
                        aria-label="Mərtəbə"
                        className="h-9 rounded-lg border border-[#D4AF66]/20 bg-[#100E0C] px-2 text-center text-[11px] text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={20}
                        value={apartment}
                        onChange={(e) => setApartment(e.target.value)}
                        placeholder="Mənzil"
                        aria-label="Mənzil"
                        className="h-9 rounded-lg border border-[#D4AF66]/20 bg-[#100E0C] px-2 text-center text-[11px] text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                      />
                    </div>

                    {/* GPS Konum */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={gpsBusy}
                        onClick={handleCaptureGps}
                        className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-medium transition-colors ${
                          gps
                            ? 'border-[#D4AF66] bg-[#D4AF66]/15 text-[#E8C983]'
                            : 'border-[#D4AF66]/25 bg-[#100E0C] text-[#D4AF66] hover:border-[#D4AF66]/60'
                        }`}
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        <span>
                          {gpsBusy
                            ? 'Konum təyin edilir...'
                            : gps
                              ? `GPS əlavə olundu (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)})`
                              : 'Konum (GPS) əlavə et'}
                        </span>
                      </button>

                      {gps && (
                        <button
                          type="button"
                          onClick={() => setGps(null)}
                          aria-label="GPS konumu sil"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF66]/20 bg-[#100E0C] text-[#9F978A] hover:text-red-400"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {gps && (
                      <div className="flex items-center gap-1 text-[10.5px] text-[#9F978A]">
                        <MapPin className="h-3 w-3 text-[#D4AF66]" />
                        <span>Xəritə linki sifarişə əlavə olunacaq</span>
                      </div>
                    )}
                    {gpsError && <p className="text-[11px] text-amber-400">{gpsError}</p>}
                  </div>
                )}

                {/* Payment Method: Cash & Card */}
                <div>
                  <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#D4AF66]">
                    Ödəniş üsulu
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('nagd')}
                      className={`flex h-9.5 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${
                        paymentMethod === 'nagd'
                          ? 'border-[#D4AF66] bg-[#D4AF66] text-[#11100E] font-semibold'
                          : 'border-[#D4AF66]/20 bg-[#181512] text-[#D8CFC2]'
                      }`}
                    >
                      <Banknote className="h-4 w-4" />
                      <span>Nəğd</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('kart')}
                      className={`flex h-9.5 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors ${
                        paymentMethod === 'kart'
                          ? 'border-[#D4AF66] bg-[#D4AF66] text-[#11100E] font-semibold'
                          : 'border-[#D4AF66]/20 bg-[#181512] text-[#D8CFC2]'
                      }`}
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>Kart</span>
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Mətbəx və ya kuryer üçün qeyd (istəyə bağlı)"
                  className="h-9.5 w-full rounded-xl border border-[#D4AF66]/20 bg-[#181512] px-3 text-xs text-[#F7F2E8] placeholder:text-[#7D756A] focus:border-[#D4AF66] focus:outline-none"
                />

                {formError && <p className="text-[11px] text-red-400">{formError}</p>}
              </div>
            </div>

            <div className="border-t border-[#D4AF66]/15 bg-[#0E0C0A] px-5 py-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9F978A]">Yekun məbləğ</span>
                <span className="text-base font-bold text-[#E4C27A]">{subtotal.toFixed(2)}₼</span>
              </div>

              <button
                type="submit"
                className="h-11 w-full rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] text-xs font-semibold text-[#11100E] shadow-lg transition-transform active:scale-[0.99]"
              >
                Sifarişi Təsdiqlə (WhatsApp)
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
