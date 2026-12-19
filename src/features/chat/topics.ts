// Live chat instant reply (REQ-103; kit chat). A problem or payment question reads a fixed answer at once, then a person
// replies. No line states a price, a promise or a date.
import type { Escalation } from '@almash/kit/chat';

export const HOLD: Partial<Record<Escalation, string>> = {
  problem: 'If anyone is hurt, call 911 first. Tell us what went wrong with your print or delivery in this chat. A team member will reply here shortly.',
  payment: 'We will check the payment on our side. A team member will reply here shortly.'
};
