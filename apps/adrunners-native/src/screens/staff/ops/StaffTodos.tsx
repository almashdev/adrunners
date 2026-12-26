import { useCallback } from 'react';
import { go } from '../../../nav';
import { Button, Columns, P, Pair } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { staffApi } from '../session';
import { day, when } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel, Rows } from './parts';

interface Todo { id: string; title: string; kind: string; role: string | null; due: string | null; priority: number; url: string | null; created_at: string; done_at: string | null; auto: boolean }
const ROLE_LABEL: Record<string, string> = { admin: 'Admin', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

/** /staff/todos: automatic To-dos close themselves when the work is done. Add one, close one. */
export function StaffTodos({ path }: RouteProps) {
  return <StaffGate path="/staff/todos">{() => <Body path={path} />}</StaffGate>;
}
/** The list holds only what this person can do (app.todo_seen, 0164). An e-Transfer is answered on Reconciliation, and its To do closes by itself. */
function Body({ path }: { path: string }) {
  const load = useCallback(() => staffApi.read<Todo[]>('todos'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="To do" sub="Automatic To-dos close themselves when the work is done." topics={['todos']} load={load}>
      {(rows, reload) => {
        const open = rows.filter((t) => !t.done_at), done = rows.filter((t) => t.done_at);
        return (
          <Columns gap={space.m}>
            <ActForm title="Add a To-do" action="todo_add" send="Add" fields={[{ name: 'title', label: 'What needs doing', required: true, max: 200 }, { name: 'due', label: 'Due (optional)', kind: 'date' }]} onDone={reload} />
            <Rows rows={open} empty="Nothing is waiting. New To-dos appear here on their own." render={(t) => (
              <Panel>
                <Line sub={[t.role ? ROLE_LABEL[t.role] ?? t.role : null, t.due ? `due ${day(t.due)}` : null, t.auto ? 'automatic' : 'added by staff', when(t.created_at)].filter(Boolean).join(', ')}>{t.title}</Line>
                <Pair>
                  {t.url ? <Button kind="quiet" title="Open" onPress={() => go(t.url!)} /> : null}
                  {t.kind !== 'etransfer_check' ? <ActButton label="Done" name="todo_close" p={{ id: t.id }} onDone={reload} /> : null}
                </Pair>
              </Panel>)} />
            {done.length > 0 ? <Panel title="Closed in the last two days">{done.map((t) => <P key={t.id} quiet>{`${t.title}, closed ${when(t.done_at)}`}</P>)}</Panel> : null}
          </Columns>);
      }}
    </OpsPage>
  );
}
