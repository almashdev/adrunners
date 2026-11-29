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
HITS=0
hit() { echo "$1"; HITS=$((HITS + 1)); }
while IFS= read -r -d '' f; do
  case "$f" in docs/handoff/BUILD_PLAN.md|docs/handoff/SETUP.md|docs/handoff/OPEN_QUESTIONS.md|docs/handoff/EXISTING.md|docs/handoff/SEO_PAGES.md|CLAUDE.md|packages/*|package-lock.json|*.png|*.svg|*.ico) continue ;; esac
  [ -f "$f" ] || continue
  if out="$(LC_ALL=C grep -n -I -e "$EM" -e "$EN" -- "$f")"; then hit "long dash: $f: $out"; fi
  if out="$(grep -n -I -E "$SECRET" -- "$f")"; then hit "secret: $f"; fi
  case "$f" in src/*|tests/*) if out="$(grep -n -I -E "$FOCUS" -- "$f")"; then hit "focused or skipped test: $f: $out"; fi ;; esac
  case "$f" in src/*|db/*|public/*) if out="$(grep -n -I -E "$WORDS" -- "$f" | grep -v -E -e '-- (from|Pattern from) CarmaCars [0-9]' -e 'except CarmaCars' -e 'ported from carmacars' -e '^[0-9]*:const SISTERS = ')"; then hit "word that does not belong here: $f: $out"; fi ;; esac
done < <(git ls-files -z --cached --others --exclude-standard)
[ "$HITS" = "0" ] || { echo "text check: $HITS problem(s)"; exit 1; }
echo "text check passed"
