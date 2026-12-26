import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useUploads, type Job } from '@almash/kit/uploads';
import { pickFiles } from './screens/account/native';
import { Button, Note, P, Pair, success, useTheme } from './ui';
import { space, type } from './theme';
import { sendFiles, uploads, useSaved } from './uploads';

/** Choose files (photos, camera, Files) and carry on: they are sent in the background, each with its own line here until it arrives. */
export function FilePicks({ group, sender, args, mb, most, check, camera = true, done, onDone }: { group: string; sender: string; args: Record<string, string>; mb: number; /** the most at once */ most: number;
  /** why the server would refuse a file, or null */ check: (type: string, size?: number) => string | null; camera?: boolean; done: string; onDone: () => void }) {
  useUploads(uploads);
  const [note, setNote] = useState<string | null>(null), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => uploads.show(group), [group]);
  useSaved(group, () => { success(); setSaved(true); onDone(); });
  const jobs = uploads.group(group), room = most - jobs.length;
  async function add(from: 'library' | 'camera' | 'files') {
    setNote(null); setSaved(false); setBusy(true);
    try {
      const all = await pickFiles(from, room), good = all.filter((f) => !check(f.type, f.size)).slice(0, room);
      const bad = all.map((f) => check(f.type, f.size)).find(Boolean);
      const said = await sendFiles(good, { group, sender, args, mb });
      setNote(said ?? bad ?? (all.length > room ? uploads.words.over(all.length - room, most) : null));
    } catch (e) { setNote(e instanceof Error ? e.message : 'The file could not be read. Try again.'); } finally { setBusy(false); }
  }
  const off = busy || room <= 0, line = uploads.line(group);
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" icon="image" title="Choose from photos" busy={busy} disabled={off} onPress={() => add('library')} />
      <Pair>
        {camera ? <Button kind="quiet" icon="camera" title="Camera" disabled={off} onPress={() => add('camera')} /> : null}
        <Button kind="quiet" icon="folder" title="PDF or file" disabled={off} onPress={() => add('files')} />
      </Pair>
      {line ? <P quiet>{line}</P> : null}
      {jobs.map((j, i) => <FileLine key={j.id} job={j} n={i + 1} />)}
      {note ? <Note kind="bad">{note}</Note> : saved && !jobs.length ? <Note kind="ok">{done}</Note> : null}
    </View>
  );
}

/** One file on its way: its name, how far it is, and what can be done about it. */
export function FileLine({ job: j, n }: { job: Job; n: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, borderTopWidth: 1, borderColor: c.line, paddingTop: space.s }}>
      <Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: j.state === 'refused' ? '100%' : 160, color: j.state === 'refused' ? c.bad : c.text, fontSize: type.body }}>{`${j.name || uploads.words.photo(n)}: ${j.state === 'refused' ? j.error ?? uploads.words.refused : j.state === 'sending' ? `${uploads.words.sending}${j.progress ? ` ${j.progress}%` : ''}` : j.state === 'done' ? uploads.words.done : j.error ? uploads.words.retrying : uploads.words.waiting}`}</Text>
      {j.state === 'refused' ? <Button kind="quiet" small title={uploads.words.retry} onPress={() => uploads.retry(j.id)} /> : null}
      <Button kind="quiet" small title={uploads.words.remove} onPress={() => uploads.remove(j.id)} />
    </View>
  );
}
