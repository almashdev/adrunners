# December 26, 2026: the app with no signal, and by voice

Investor update: The phone app opens an advertiser's slots with no signal, and long forms can be filled by voice.

- **No signal:** the site's pages and an advertiser's slots that were opened before open again, with the time they were loaded. Private links, files and staff pages are never kept on the phone.
- **Voice:** "Speak instead of typing" under a long box and "Fill by voice" on a long form, for advertisers and staff. The clip goes through the site's server to Cloudflare's speech service, becomes words, and we do not keep it.
- **Distributors:** Directions on each route.

Guides: advertiser and staff (AdRunners on your Home and Lock Screen). What's new: `p2026-12-26-app-voice`. Change record: `docs/changes/0136_learn_content.md`. App: new native module (microphone), so a new store build is needed; older versions keep working.
