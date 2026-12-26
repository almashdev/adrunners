# Phone app: the reply box of a live chat stands above the keyboard (REQ-112, REQ-133)

**Fault.** On an iPhone the keyboard covered the reply box in Live chat. The box stands under the scrolling part of the page, and only the
scrolling part made room for the keyboard. Android was right.

**Fix.** `Screen` in `apps/adrunners-native/src/ui.tsx` lifts the whole page when it has such a foot.

**The Simulator check now does more** (`.github/workflows/app-shots-portals.yml`, `apps/adrunners-native/scripts/sim-check.ts`):

- types in the lowest field of the slot request form, of Settings and of a chat
- opens the account once more with no signal
- sends one real artwork file and says whether every byte arrived
- shows an error the app reports as an error line in the log
- can run on an Intel Mac, which is slower and often free when the others are not

Only the build for the Simulator holds these steps. Roles: every staff role that answers chats.
