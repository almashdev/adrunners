import type { ComponentType } from 'react';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { useTheme } from '@almash/kit/native-app/theme';
import { ICONS, type IconName } from './icons-data';

export type { IconName };
const SHAPE = { path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline, polygon: Polygon, ellipse: Ellipse } as unknown as Record<string, ComponentType<object>>;

/** One icon of the site's set (lucide), drawn natively. Decorative: the words beside it, or the button's label, say what it means. */
export function Icon({ name, size = 20, color, stroke = 2, fill = 'none' }: { name: IconName; size?: number; color?: string; stroke?: number; fill?: string }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color ?? c.text} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ICONS[name].map(([shape, attrs], i) => { const S = SHAPE[shape]!; return <S key={i} {...(attrs as Record<string, string>)} />; })}
    </Svg>
  );
}
