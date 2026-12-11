import { go } from '../../nav';
import { Button, Enter, H1, P, Row, Screen } from '../../ui';
import { StaffGate } from './StaffGate';
import { staffSignOut } from './session';

/** The More tab: every menu item the role sees on the site, in the site's order. */
export function StaffMore() {
  return (
    <StaffGate path="/staff">{(me) => (
      <Screen>
        <H1>More</H1>
        <P quiet>{me.role_label}</P>
        {me.nav.map((n, i) => <Enter key={n.href} index={i}><Row title={n.label} onPress={() => go(n.href)} /></Enter>)}
        <Button kind="quiet" title="Sign out" onPress={staffSignOut} />
      </Screen>)}
    </StaffGate>
  );
}
