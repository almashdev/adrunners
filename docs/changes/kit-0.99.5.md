# Kit 0.99.5: a refused form keeps your words, and nothing covers a field (REQ-135)

**Faults.** A refused form on a request page or a pay page came back empty (promo code, change request, tip). The Speak button lay over Save,
the Chat button over the field being typed in, and tick boxes were small for a thumb.

**Fix.** Kit 0.99.5 in the site and in the phone app, and `<KeepPlace />` once in `src/app/layout.tsx`, so every page has it. It also holds the
page where the person pressed, unless the answer stands in the page itself, as on Agents: then the page goes to the answer. Our own CSS for
the Speak button is gone: the kit sets its place. `tests/e2e/pay.spec.ts` checks the kept words.

No migration.
