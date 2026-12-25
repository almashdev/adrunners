import { Text, View } from 'react-native';
import { longDate } from '../../api';
import { P, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { fillDays, type DayCount } from './model';

/** Scans for each day, one colour. The words under it say what the bars show, so nobody has to read them by eye. */
export function DayBars({ days, today }: { days: DayCount[]; today: string }) {
  const { c } = useTheme(), rows = fillDays(days, today);
  if (!rows.length) return null;
  const top = Math.max(...rows.map((d) => d.scans), 1), best = rows.reduce((a, b) => (b.scans > a.scans ? b : a)), short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <View style={{ gap: space.s }} accessible accessibilityRole="image" accessibilityLabel={`Scans each day, the last ${rows.length} days. Most on ${longDate(best.day)}: ${best.scans}.`}>
      <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>Scans each day</Text>
      <View style={{ height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1, borderColor: c.line }}>
        {rows.map((d) => <View key={d.day} style={{ flex: 1, maxWidth: 28, height: d.scans ? Math.max(3, Math.round((d.scans / top) * 92)) : 0, backgroundColor: c.ink, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{[rows[0]!, rows[rows.length - 1]!].map((d, i) => <Text key={i} style={{ color: c.text2, fontSize: type.small }}>{short(d.day)}</Text>)}</View>
      {best.scans > 0 ? <P quiet>{`Best day: ${longDate(best.day)}, ${best.scans} ${best.scans === 1 ? 'scan' : 'scans'}.`}</P> : null}
    </View>
  );
}
