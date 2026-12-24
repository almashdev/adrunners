import { go } from '../../nav';
import { pathIcon } from '../../icon-names';
import { Button, Columns, Group, Header, Row, Screen } from '../../ui';
import { StaffGate } from './StaffGate';
import { staffSignOut } from './session';

/** The More tab: every menu item the role sees on the site, in the site's order, on two cards side by side on a tablet. */
export function StaffMore() {
  return (
    <StaffGate path="/staff">{(me) => {
      const half = Math.ceil(me.nav.length / 2);
      return (
        <Screen>
          <Header eyebrow={me.role_label} title="More" />
          <Columns>{[me.nav.slice(0, half), me.nav.slice(half)].map((part, k) => (
            <Group key={k}>{part.map((n, i) => <Row key={n.href} icon={pathIcon(n.href) ?? 'circle'} title={n.label} onPress={() => go(n.href)} last={i === part.length - 1} />)}</Group>))}</Columns>
          <Button kind="quiet" icon="bug" title="Report a problem" onPress={() => go('/staff/bug-reports')} />
          <Button kind="quiet" icon="log-out" title="Sign out" onPress={staffSignOut} />
        </Screen>);
    }}</StaffGate>
  );
}
