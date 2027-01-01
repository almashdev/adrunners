import 'server-only';
import { aiChat } from '@almash/kit/ai';
import { runEtransferJudge, type JudgeItem } from '@almash/kit/payments/etransfer-judge';
import { aiSpend } from './ai-spend';
import { rpc } from './db';

/** e-Transfers the code could not place (REQ-150): the website's AI names a slot, the database checks it, then Finance gets a To do.
 *  The AI being away never stops the rest. */
export async function matchEtransfers(): Promise<Record<string, number>> {
  let ai = { asked: 0, recorded: 0 };
  try {
    ai = await runEtransferJudge({
      due: () => rpc<JudgeItem[]>('bank_receipt_ai_due'),
      ask: (c) => aiChat(process.env, c, { timeoutMs: 30_000, purpose: 'etransfer', spend: aiSpend }),
      said: (p) => rpc<boolean>('bank_receipt_ai_said', { p })
    });
  } catch { /* the next minute asks again */ }
  const t = await rpc<{ recorded: number; asked: number }>('bank_receipt_tick');
  return { ai_asked: ai.asked, ai_recorded: ai.recorded, recorded: t.recorded, to_people: t.asked };
}
