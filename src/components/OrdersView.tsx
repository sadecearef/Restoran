import React from 'react';
import { Building2, CheckCircle2, Clock, ExternalLink, MapPin, ShoppingCart } from 'lucide-react';
import { CartItem, PlacedOrder } from '../types';

interface OrdersViewProps {
  cart: CartItem[];
  orders: PlacedOrder[];
  onOpenCart: () => void;
  onGoMenu: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  cart,
  orders,
  onOpenCart,
  onGoMenu,
}) => {
  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartTotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);

  return (
    <main className="relative z-10 px-3 pt-3 pb-20 space-y-4">
      <div className="flex items-center gap-1.5">
        <span className="h-4 w-[2.5px] rounded-full bg-[#D4AF66]" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-[#F7F2E8]">Sifarişlər</h1>
      </div>

      <section className="rounded-2xl border border-[#D4AF66]/25 bg-[#15120F] p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D4AF66]/15 text-[#D4AF66]">
              <ShoppingCart className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-xs font-semibold text-[#F7F2E8]">
                Aktiv Səbət ({cartCount} məhsul)
              </h2>
              <p className="text-[11px] text-[#D4AF66]">Cəmi: {cartTotal.toFixed(2)}₼</p>
            </div>
          </div>

          {cartCount > 0 ? (
            <button
              type="button"
              onClick={onOpenCart}
              className="rounded-full bg-gradient-to-r from-[#E2BF76] to-[#BE9042] px-3.5 py-1.5 text-[11px] font-semibold text-[#11100E]"
            >
              Sifariş ver
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoMenu}
              className="rounded-full border border-[#D4AF66]/35 px-3.5 py-1.5 text-[11px] font-medium text-[#D4AF66]"
            >
              Menyuya bax
            </button>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#D4AF66]">
          Sifariş Tarixçəsi
        </h2>

        {orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D4AF66]/20 bg-[#15120F]/70 p-6 text-center">
            <Clock className="mx-auto h-7 w-7 text-[#D4AF66]/50" />
            <p className="mt-2 text-xs font-medium text-[#F7F2E8]">
              Hələ təsdiqlənmiş sifariş yoxdur
            </p>
            <p className="mt-1 text-[10.5px] text-[#9F978A]">
              Səbətdən sifariş verdikdən sonra burada əks olunacaq
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => {
              const details = [
                order.building ? `Bina ${order.building}` : '',
                order.block ? `Blok ${order.block}` : '',
                order.floor ? `Mərtəbə ${order.floor}` : '',
                order.apartment ? `Mənzil ${order.apartment}` : '',
              ].filter(Boolean);

              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[#D4AF66]/20 bg-[#15120F] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D4AF66]" />
                      <span className="truncate text-xs font-semibold text-[#F7F2E8]">
                        Sifariş #{order.id}
                      </span>
                      <span className="text-[11px] text-[#9F978A]">
                        · {order.modeLabel} · {order.paymentMethod === 'nagd' ? 'Nəğd' : 'Kart'}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#E4C27A]">
                      {order.total.toFixed(2)}₼
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-[#C8BFB2]">{order.itemsSummary}</p>

                  {(order.address || order.gps) && (
                    <p className="mt-1 flex items-center gap-1 text-[10.5px] text-[#9F978A]">
                      <MapPin className="h-3 w-3 shrink-0 text-[#D4AF66]" />
                      <span className="truncate">
                        {order.address ||
                          `GPS: ${order.gps?.lat.toFixed(4)}, ${order.gps?.lng.toFixed(4)}`}
                      </span>
                    </p>
                  )}

                  {details.length > 0 && (
                    <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-[#9F978A]">
                      <Building2 className="h-3 w-3 shrink-0 text-[#D4AF66]" />
                      <span className="truncate">{details.join(', ')}</span>
                    </p>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="text-[#7D756A]">{order.createdAtText}</span>
                    <a
                      href={order.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#25D366] hover:underline"
                    >
                      <span>WhatsApp-da aç</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
};
