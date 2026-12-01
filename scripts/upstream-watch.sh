#!/bin/sh
# Opens an issue when Glasshouse, which Debloat-TV is built on, publishes a
# release that main has not merged. It changes no code: each upstream release
# is merged, audited and tried on a TV by hand before Debloat-TV releases it.
#
#   scripts/upstream-watch.sh            needs gh, signed in, and a full clone
#   UPSTREAM_REPO=owner/name             another upstream
#   DRY_RUN=1                            print the issue instead of opening it
set -eu

UPSTREAM_REPO=${UPSTREAM_REPO:-rorygallagher2024/glasshouse}
cd "$(dirname "$0")/.."

tag=$(gh api "repos/$UPSTREAM_REPO/releases/latest" --jq .tag_name)
[ -n "$tag" ] || { echo "no upstream release"; exit 1; }

# Debloat-TV has tags of its own with the same names, so the upstream one is
# kept under a ref of its own.
git fetch -q --no-tags "https://github.com/$UPSTREAM_REPO.git" \
  "+refs/tags/$tag:refs/upstream-watch/$tag"
upstream="refs/upstream-watch/$tag"

if git merge-base --is-ancestor "$upstream" HEAD; then
  echo "Glasshouse $tag is already merged"
  exit 0
fi

title="Glasshouse $tag is out"
open=$(gh issue list --state open --search "\"$title\" in:title" --json title --jq "map(select(.title == \"$title\")) | length")
if [ "$open" != "0" ]; then
  echo "an issue for $tag is already open"
  exit 0
fi

base=$(git merge-base "$upstream" HEAD)
commits=$(git rev-list --count "$base..$upstream")

# The parts where an upstream change could weaken Debloat-TV's hardening or
# reach somewhere new: auth and routes, updates and installs, the network,
# MQTT, what deploy.sh puts on the TV, and CI.
# shellcheck disable=SC2016 # the backticks are Markdown, not a command
sensitive=$(git diff --name-only "$base" "$upstream" -- \
  server/lib/routes.js server/lib/updater.js server/lib/updatekey.js \
  server/lib/fetch.js server/lib/installer.js server/lib/catalog.js \
  server/lib/repo.js server/lib/mqtt.js server/lib/mqtt-state.js \
  server/lib/ha.js server/lib/haentity.js server/lib/devtools.js \
  server/lib/privacy.js server/lib/doh.js server/lib/appdns.js \
  server/lib/sshkeys.js server/lib/backup.js server/tvweb.js \
  server/deploy.sh server/tvwebctl server/50-tvweb.sh hbc .github \
  package.json package-lock.json | sed 's/^/- `/; s/$/`/')
[ -n "$sensitive" ] || sensitive='- none'

hosts=$(git diff "$base" "$upstream" -- server ':!server/assets/i18n' |
  grep '^+' | grep -v '^+++' |
  grep -oE 'https?://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+' |
  grep -vE '://(127\.0\.0\.1|localhost|example\.(com|org))$' | sort -u | sed 's/^/- /' || true)
[ -n "$hosts" ] || hosts='- none'

body=$(cat <<EOF
Glasshouse [$tag](https://github.com/$UPSTREAM_REPO/releases/tag/$tag) is out, $commits commits past what main has merged.

Before Debloat-TV takes it: merge it on a branch with the rebrand, keep the hardening, audit the changes, run the checks, try it on a TV, then release.

### Sensitive files changed upstream

$sensitive

### Addresses in new server code

$hosts
EOF
)

if [ "${DRY_RUN:-}" = 1 ]; then
  printf '%s\n\n%s\n' "$title" "$body"
else
  gh issue create --title "$title" --body "$body"
fi
