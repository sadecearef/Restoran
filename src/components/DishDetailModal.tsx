import React, { useEffect, useState } from 'react';
import { Clock, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { playStepSound, playTapSound } from '../lib/feedback';
import { MenuItem } from '../types';
import { DishVisual } from './DishVisual';

interface DishDetailModalProps {
  dish: MenuItem | null;
  onClose: () => void;
  onAddToCart: (
    item: MenuItem,
    quantity: number,
    selectedOptions?: Record<string, string>,
    sourceEl?: HTMLElement | null
  ) => void;
}

export const DishDetailModal: React.FC<DishDetailModalProps> = ({
  dish,
  onClose,
  onAddToCart,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!dish) return;
    setQuantity(1);
    const defaults: Record<string, string> = {};
    dish.optionGroups?.forEach((group) => {
      if (group.choices.length > 0) {
        defaults[group.name] = group.choices[0];
      }
    });
    setSelectedOptions(defaults);
  }, [dish]);

  useEffect(() => {
    if (!dish) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [dish, onClose]);

  if (!dish) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dish-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-[#D4AF66]/30 bg-[#14120F] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Bağla"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF66]/30 bg-[#0B0A09]/80 text-[#F5EFE6] backdrop-blur-md hover:border-[#D4AF66] hover:text-[#D4AF66] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Scrollable Content */}
        <div className="overflow-y-auto">
          <div className="aspect-[4/3] w-full overflow-hidden bg-[#100E0C]">
            <DishVisual item={dish} className="h-full w-full" />
          </div>

          <div className="p-6">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#D4AF66]">
              {dish.tag && <span className="font-medium uppercase tracking-wider">{dish.tag}</span>}
              {dish.prepMinutes && (
                <>
                  {dish.tag && <span aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1 text-[#A89F91]">
                    <Clock className="h-3.5 w-3.5" />
                    ~{dish.prepMinutes} dəq
                  </span>
                </>
              )}
            </div>

            <h2
              id="dish-modal-title"
              className="mt-2 font-display text-3xl font-semibold text-[#F5EFE6]"
            >
              {dish.name}
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-[#A89F91]">{dish.description}</p>

            {/* Customization Option Groups */}
            {dish.optionGroups && dish.optionGroups.length > 0 && (
              <div className="mt-6 space-y-5 border-t border-[#D4AF66]/12 pt-5">
                {dish.optionGroups.map((group) => (
                  <div key={group.name}>
                    <p className="mb-2.5 text-xs font-medium tracking-wider uppercase text-[#D8CFC2]">
                      {group.name}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {group.choices.map((choice) => {
                        const active = selectedOptions[group.name] === choice;
                        return (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setSelectedOptions((prev) => ({ ...prev, [group.name]: choice }));
                            }}
                            className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-all active:scale-95 ${
                              active
                                ? 'bg-[#D4AF66] text-[#0B0A09] font-semibold'
                                : 'border border-[#D4AF66]/20 bg-[#1B1814] text-[#C8BFB2] hover:border-[#D4AF66]/50'
                            }`}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="flex items-center justify-between gap-4 border-t border-[#D4AF66]/15 bg-[#110F0D] px-6 py-4">
          <div className="inline-flex h-12 items-center rounded-xl border border-[#D4AF66]/25 bg-[#0B0A09] px-1.5">
            <button
              type="button"
              onClick={() => {
                playStepSound('down');
                setQuantity((q) => Math.max(1, q - 1));
              }}
              aria-label="Sayı azalt"
              className="flex h-10 w-10 items-center justify-center text-[#A89F91] hover:text-[#F5EFE6] active:scale-90 transition-transform"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums text-[#F5EFE6]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => {
                playStepSound('up');
                setQuantity((q) => Math.min(12, q + 1));
              }}
              aria-label="Sayı artır"
              className="flex h-10 w-10 items-center justify-center text-[#A89F91] hover:text-[#F5EFE6] active:scale-90 transition-transform"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => {
              onAddToCart(dish, quantity, selectedOptions, e.currentTarget);
              onClose();
            }}
            className="flex h-12 flex-1 items-center justify-center gap-2.5 rounded-xl bg-[#D4AF66] px-5 text-sm font-semibold text-[#0B0A09] transition-all hover:bg-[#E8C98E] active:scale-[0.97]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Əlavə et · {(dish.price * quantity).toFixed(2)}₼</span>
          </button>
        </div>
      </div>
    </div>
  );
};
