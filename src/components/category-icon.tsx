import {
  Bot,
  Code,
  BarChart3,
  Palette,
  TrendingUp,
  Globe,
  Ruler,
  FlaskConical,
  BookOpen,
  Sparkles,
  Languages,
  BarChart2,
  GraduationCap,
  LucideIcon,
} from 'lucide-react';

/**
 * Maps category ID → lucide line icon component.
 * All emoji icons have been replaced with clean line icons.
 */
const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  ai: Bot,
  programming: Code,
  'data-science': BarChart3,
  design: Palette,
  business: TrendingUp,
  language: Globe,
  math: Ruler,
  science: FlaskConical,
};

const FALLBACK_ICON = BookOpen;

interface CategoryIconProps {
  categoryId: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Renders a pure line icon for a given category ID.
 * Replaces all emoji-based category icons across the platform.
 */
export function CategoryIcon({ categoryId, size = 16, className, style }: CategoryIconProps) {
  const Icon = CATEGORY_ICON_MAP[categoryId] ?? FALLBACK_ICON;
  return <Icon size={size} className={className} style={style} strokeWidth={1.8} />;
}

/**
 * Returns the lucide icon component for a given category ID.
 * Useful when you need the icon component itself (e.g. in maps).
 */
export function getCategoryIcon(categoryId: string): LucideIcon {
  return CATEGORY_ICON_MAP[categoryId] ?? FALLBACK_ICON;
}
