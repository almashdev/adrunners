# January 1, 2027: e-Transfers find their slot

Built 2027-01-01 (migrations 0184 and 0185, almash REQ-150).

Investor update: An advertiser can pay by Interac e-Transfer with their request number, and the team sees at once which slot the money is for.

- The bank's e-Transfer email is matched with what an advertiser owes. A person records it, until the owner lets proven ones be recorded by themselves.
- The payment page shows how to pay by e-Transfer beside the card form. The receipt says how the money came in.
- An e-Transfer that did not work: the advertiser reads why, and what is still to pay.
- Finance can take a payment back, move it to another slot or change its amount. The history keeps everything and no money moves.
- Every list says Part paid or Waiting for payment while money is open.
- Change record: `docs/changes/0184_etransfer_match.md`.
