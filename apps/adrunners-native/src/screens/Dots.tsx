import Svg, { Circle, Line } from 'react-native-svg';
import { View } from 'react-native';
import { useTheme } from '../ui';
import { radius } from '../theme';

/** Dots in a square, 0 to 100 both ways: where photos were taken, with no map and no address behind them (site: Coverage.tsx). */
export function Dots({ points, label }: { points: Array<[number, number]>; label: string }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 360, aspectRatio: 1, borderRadius: radius.inner, overflow: 'hidden', backgroundColor: c.surface }}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        {[20, 40, 60, 80].flatMap((n) => [<Line key={`x${n}`} x1={n} x2={n} y1={0} y2={100} stroke={c.line} strokeWidth={0.4} />, <Line key={`y${n}`} y1={n} y2={n} x1={0} x2={100} stroke={c.line} strokeWidth={0.4} />])}
        {points.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.4} fill={c.ink} fillOpacity={0.7} />)}
      </Svg>
    </View>
  );
}
