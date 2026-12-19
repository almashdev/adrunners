# Change record: REQ-103 upsell, Hide My Email and chat instant reply (kit 0.40.0, migration 0071)

| Migration | What | Source |
|---|---|---|
| 0071_learn_content | Advertiser guide tip: volume price and Hide My Email | `npm run learn:migration` |

Code: `printNudge` in `src/lib/pricing.ts` (kit `upsell` over the rate card's quantity breaks) shown in the calculator and returned by `POST /request/estimate` for the app; `AppleRelayNote` under customer email fields; chat hold lines in `src/features/chat/topics.ts`.
