import React from 'react';
import {Truck, Users, UtensilsCrossed} from 'lucide-react';
import {Tariff} from '../types/taxi';

const ICONS: Partial<Record<Tariff['id'], React.ComponentType<{className?: string}>>> = {
  together: Users,
  cargo: Truck,
  food: UtensilsCrossed,
};

interface TariffVisualProps {
  tariff: Tariff;
  alt: string;
  size: 'small' | 'large';
}

/** Фото машины тарифа или, если фото нет, крупная иконка услуги. */
export const TariffVisual: React.FC<TariffVisualProps> = ({tariff, alt, size}) => {
  const Icon = ICONS[tariff.id];
  if (tariff.imageUrl || !Icon) {
    return (
      <img
        src={tariff.imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={
          size === 'small'
            ? 'h-11 w-16 rounded-lg object-cover bg-white mix-blend-multiply'
            : 'aspect-[4/3] w-full object-cover rounded-xl'
        }
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={alt}
      className={
        size === 'small'
          ? 'flex h-11 w-16 items-center justify-center rounded-lg bg-white'
          : 'flex aspect-[4/3] w-full items-center justify-center rounded-xl'
      }
      style={{color: tariff.accentColor, backgroundColor: size === 'large' ? `${tariff.accentColor}14` : undefined}}
    >
      <Icon className={size === 'small' ? 'h-6 w-6' : 'h-20 w-20'} />
    </div>
  );
};
