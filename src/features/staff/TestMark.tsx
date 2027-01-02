import { Act } from './Act'

/** A test of our own among the leads and requests (0207): it stays in the lists with this mark and out of every count, alert and report. */
export const TestBadge = () => <span className="inline-flex items-center rounded-full bg-neutral-200 px-2.5 py-0.5 text-xs font-bold text-neutral-700">Test</span>
export const TestMark = ({ kind, id, on }: { kind: 'lead' | 'booking'; id: string; on: boolean }) => (
  <div data-testid="test-mark"><Act action="test_mark" hidden={{ kind, id, on: String(!on) }} label={on ? 'This is real: count it again' : 'Mark as a test'} quiet />
    <p className="mt-1 text-xs text-mid">{on ? 'It counts nowhere and alerts nobody.' : 'For a request you made yourself. It leaves every count, alert and report. A paid one cannot be a test.'}</p></div>)
