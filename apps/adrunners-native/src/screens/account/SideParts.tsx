import { useState } from 'react';
import { View } from 'react-native';
import { go } from '../../nav';
import { Button, Field, success } from '../../ui';
import { space } from '../../theme';
import { acct, Says, type Said } from './controls';

/** The code of a gift card, and the one button under it. */
function CodeForm({ send, title }: { send: (code: string) => Promise<Said>; title: string }) {
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  return (
    <View style={{ gap: space.s }}>
      <Field label="Gift card code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={40} />
      <Says said={said} />
      <Button title={title} busy={busy} disabled={busy || code.trim().length < 4} onPress={async () => { setBusy(true); setSaid(null); setSaid(await send(code)); setBusy(false); }} />
    </View>
  );
}
/** On the pay screen of a slot: the card pays all of it or a part, then the next screen shows what is left. */
export const UseGift = ({ link }: { link: string }) => <CodeForm title="Use the gift card" send={async (code) => { const r = await acct.useGift(link, code); if (!r.ok) return { kind: 'bad', text: r.error }; success(); go(r.data.go); return null; }} />;
export const CheckGift = () => <CodeForm title="Show what is left" send={async (code) => { const r = await acct.giftBalance(code); return r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }; }} />;

/** Pay an open invoice, or a gift card that waits for its money. */
export function PaySide({ kind, token, title, onDone }: { kind: 'invoice' | 'gift-cards'; token: string; title: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function pay() {
    setBusy(true); setSaid(null);
    const r = await acct.paySide(kind, token);
    setBusy(false);
    if (!r.ok) return setSaid({ kind: 'bad', text: r.error });
    if (r.data.link) return go(`/pay/${r.data.link}`);
    setSaid({ kind: 'ok', text: r.data.message }); onDone();
  }
  return <View style={{ gap: space.s }}><Says said={said} /><Button title={title} onPress={pay} busy={busy} /></View>;
}
