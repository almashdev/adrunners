// Lens (REQ-112): AdRunners' private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
// tests/unit/lens-skip.test.ts walks every link page in src/app and fails when one is missing here.
export const LENS_SKIP = /^\/(account|gift-cards|invoice|my-partner|my-request|my-routes|my-statement|notifications|pay|print-job|request|reset-password|review|sign|unsubscribe|r|app|investor|staff|sso|waitlist|call|c|q)(\/|$)/i
