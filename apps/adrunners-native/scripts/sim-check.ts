// What nobody can do by hand on the build Mac, done from inside the app (.github/workflows/app-shots-portals.yml). Only
// `saved-portals.mjs prepare` starts it, in the build for the Simulator: no other build has it. A screen's link says what to do:
//   ?sim=type   put the cursor in the lowest field of the page, so the keyboard comes up
//   ?sim=chat   open that chat first (`simChat`), then the same
//   ?sim=pick   open the list of reports on Accounting and type in a search box over it: its title stays under the clock, its foot above the keyboard
//   ?sim=off    once the page is there, the site stops answering, as with no signal; ?sim=on brings it back
import * as FileSystem from 'expo-file-system/legacy';
import { Keyboard, Linking, TextInput, type HostInstance } from 'react-native';
import { sendFiles } from '../src/uploads';

type Input = HostInstance & { focus(): void };
declare global { var simInputs: Set<Input> | undefined; var simChat: string | undefined; var simPick: boolean | undefined; var simClose: (() => void) | undefined; var simSearch: Input | null | undefined }

/** The lowest field of the page that just opened: the pages under it keep theirs, and those were there `before`. */
async function lowest(before: Set<Input>): Promise<Input | null> {
  const all = [...globalThis.simInputs ?? []], own = all.filter((i) => !before.has(i));
  const at = await Promise.all((own.length ? own : all).map((i) => new Promise<{ i: Input; y: number }>((done) => { i.measureInWindow((_x, y) => done({ i, y })); setTimeout(() => done({ i, y: -1 }), 500); })));
  return at.sort((a, b) => b.y - a.y)[0]?.i ?? null;
}

export function startSimCheck(o: { server: string; chat: string; piece: string; times: number; name: string }): void {
  // a field under the keyboard is a fault nobody should have to find in a picture
  Keyboard.addListener('keyboardDidShow', (e) => setTimeout(() => TextInput.State.currentlyFocusedInput()?.measureInWindow((_x, y, _w, h) => {
    if (y + Math.min(h, 60) > e.endCoordinates.screenY) void fetch(`${o.server}/sim/covered`);
  }), 1500));
  Linking.addEventListener('url', ({ url }) => {
    const what = /[?&]sim=(\w+)/.exec(url)?.[1];
    globalThis.simChat = what === 'chat' ? o.chat : undefined;
    globalThis.simPick = what === 'pick';
    globalThis.simClose?.(); // or it covers the pages after it
    globalThis.simClose = undefined;
    Keyboard.dismiss();
    const before = new Set(globalThis.simInputs);
    if (what === 'type' || what === 'chat') setTimeout(() => void lowest(before).then((i) => { if (i) i.focus(); else void fetch(`${o.server}/sim/no-field`); }), 2200);
    if (what === 'pick') setTimeout(() => { if (globalThis.simSearch) globalThis.simSearch.focus(); else void fetch(`${o.server}/sim/no-field`); }, 2200);
    if (what === 'off') setTimeout(() => void fetch(`${o.server}/sim/off`), 3500);
    if (what === 'on') void fetch(`${o.server}/sim/on`);
  });
  // one artwork file, about 1 MB, through the app's own background transfer: the Mac says whether every byte came
  setTimeout(() => void (async () => {
    const uri = `${FileSystem.cacheDirectory}sim-artwork.png`;
    await FileSystem.writeAsStringAsync(uri, o.piece.repeat(o.times), { encoding: 'base64' });
    await sendFiles([{ uri, name: o.name, type: 'image/png' }], { group: 'artwork:simulator', sender: 'artwork', args: { booking_id: 'simulator' }, mb: 25 });
  })(), 8000);
}
