import React from 'react';
import {
  Cpu,
  Gift,
  Headphones,
  Home,
  Laptop,
  Package,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Utensils,
  Watch,
} from 'lucide-react';

const ICON_MAP: Record<string, React.FC<{ className?: string; strokeWidth?: number }>> = {
  Shirt,
  Smartphone,
  Cpu,
  Sparkles,
  Watch,
  ShoppingBag,
  Home,
  Utensils,
  Package,
  Headphones,
  Laptop,
  Tag,
  Gift,
};

export const AVAILABLE_CATEGORY_ICONS = Object.keys(ICON_MAP);

export const CategoryIcon: React.FC<{
  name?: string;
  className?: string;
  strokeWidth?: number;
}> = ({ name = 'Package', className = 'w-5 h-5', strokeWidth = 1.75 }) => {
  const IconComp = ICON_MAP[name] || Package;
  return <IconComp className={className} strokeWidth={strokeWidth} />;
};
