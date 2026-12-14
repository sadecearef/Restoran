import React, { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { useResolvedImageSrc } from '../lib/mediaStore';

export interface FlyingCartOrb {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  image?: string;
  label: string;
}

interface FlyToCartLayerProps {
  orbs: FlyingCartOrb[];
}

const SingleFlyingOrb: React.FC<{ orb: FlyingCartOrb }> = ({ orb }) => {
  const [progress, setProgress] = useState(0);
  const resolvedImage = useResolvedImageSrc(orb.image);

  useEffect(() => {
    let rafId = 0;
    const duration = 500;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-in-out
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const currentX = orb.startX + (orb.endX - orb.startX) * progress;
  // Parabolic upward arc peaking mid-flight
  const arcLift = Math.sin(progress * Math.PI) * -46;
  const currentY = orb.startY + (orb.endY - orb.startY) * progress + arcLift;
  const scale = 1 - progress * 0.65;
  const opacity = progress > 0.85 ? (1 - progress) / 0.15 : 1;

  return (
    <div
      style={{
        transform: `translate3d(${currentX - 22}px, ${currentY - 22}px, 0) scale(${scale})`,
        opacity,
      }}
      className="fixed left-0 top-0 z-[70] flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#F3D892] bg-[#14100C] shadow-[0_0_22px_rgba(228,194,122,0.75)] will-change-transform"
    >
      {resolvedImage ? (
        <img
          src={resolvedImage}
          alt={orb.label}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="h-5 w-5 text-[#E4C27A]" />
      )}
    </div>
  );
};

export const FlyToCartLayer: React.FC<FlyToCartLayerProps> = ({ orbs }) => {
  if (orbs.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {orbs.map((orb) => (
        <SingleFlyingOrb key={orb.id} orb={orb} />
      ))}
    </div>
  );
};
