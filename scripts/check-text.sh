#!/usr/bin/env bash
# Text check, the first step of the checks: in what we write there is no long dash (em or en), no focused test,
# no obvious secret, no CarmaCars word in AdRunners source, and no third-party analytics. Same rules as the kit's
# almash-check-text, over this repository's own files. The handoff pack (docs/handoff, CLAUDE.md) and the vendored kit
# (packages/) are copies from the platform repository and are checked there.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
EM=$'\xe2\x80\x94'; EN=$'\xe2\x80\x93'
SECRET='(AKIA[0-9A-Z]{16}|sk_live_[0-9A-Za-z]{16,}|rk_live_[0-9A-Za-z]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,})'
FOCUS='(\.only\(|\bfit\(|\bfdescribe\(|\.skip\()'
WORDS='(CarmaCars|carmacars|\brenter|\bvehicle|car rental|@vercel/|vercel\.json|almash\.ca/api/contact)'
# "Available", never "free", for a day, a slot, a run, an item or a lead. "Free" stays where something costs nothing (a free quote).
# The guide content and the deck updates are built from files that are read here.
THING='(date|day|time|slot|run|place|spot|area|lead|item|industry|hour|month|week|car)'
FREE="\\bfreed\\b|\\bfrees? up\\b|\\bfree (right )?now\\b|\\bfree (close|near)|\\b(still|what is|that's|next) free\\b|\\bfree (run )?${THING}s?\\b|\\b${THING}s?[^ .,;:]{0,4} (is|are|was|were|becomes?) (now |still |again )?free\\b|\\bteam (is|are) free\\b"
HITS=0
hit() { echo "$1"; HITS=$((HITS + 1)); }
while IFS= read -r -d '' f; do
  case "$f" in docs/handoff/SETUP.md|docs/handoff/OPEN_QUESTIONS.md|docs/handoff/SEO_PAGES.md|CLAUDE.md|packages/*|package-lock.json|*.png|*.svg|*.ico) continue ;; esac
  [ -f "$f" ] || continue
  if out="$(LC_ALL=C grep -n -I -e "$EM" -e "$EN" -- "$f")"; then hit "long dash: $f: $out"; fi
  if out="$(grep -n -I -E "$SECRET" -- "$f")"; then hit "secret: $f"; fi
  case "$f" in src/*|tests/*) if out="$(grep -n -I -E "$FOCUS" -- "$f")"; then hit "focused or skipped test: $f: $out"; fi ;; esac
  case "$f" in src/*|db/*|public/*) if out="$(grep -n -I -E "$WORDS" -- "$f" | grep -v -E -e '-- (from|Pattern from) CarmaCars [0-9]' -e 'except CarmaCars' -e 'ported from carmacars' -e '^[0-9]*:const SISTERS = ')"; then hit "word that does not belong here: $f: $out"; fi ;; esac
  case "$f" in docs/guides/content/*|src/content/deck-updates.json|apps/*/saved-*|*.test.*|*/LICENSE*) ;;
    src/*|apps/*|emails/*|docs/guides/*|docs/academy/*|docs/releases/*|docs/notifications/*|db/migrations/020[1-9]_*|db/migrations/02[1-9]?_*) case "$f" in *_learn_content.sql|*_say_available.sql) ;; *)
      if out="$(grep -n -i -I -o -E ".{0,40}($FREE).{0,40}" -- "$f" | grep -v -i -E 'free (day|time|trial)s? (trial|of charge)')"; then hit "say available, not free: $f: $out"; fi ;; esac ;; esac
done < <(git ls-files -z --cached --others --exclude-standard)
[ "$HITS" = "0" ] || { echo "text check: $HITS problem(s)"; exit 1; }
echo "text check passed"
