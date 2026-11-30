#!/usr/bin/env bash
# Copies the latest Policy Tracker dashboard and bill data from the private
# "tracker" repo and publishes them ENCRYPTED, so only the login can open them.
#
# Needs three repo secrets:
#   TRACKER_TOKEN     read-only token for the tracker repo (Contents: Read-only)
#   TRACKER_USERNAME  the tracker login's username
#   TRACKER_PASSWORD  the tracker login's password
# Without them, the page is built with no tracker data and says it isn't available.
# The readable files stay in .tracker-src/, which is never published or committed.
set -euo pipefail

if [ -z "${TRACKER_TOKEN:-}" ] || [ -z "${TRACKER_USERNAME:-}" ] || [ -z "${TRACKER_PASSWORD:-}" ]; then
  echo "Tracker secrets not set: building the page without tracker data."
  exit 0
fi

src=.tracker-src
api=https://api.github.com/repos/alexanderredfield-dev/tracker/contents
mkdir -p "$src"

get() {
  curl -fsSL \
    -H "Authorization: Bearer $TRACKER_TOKEN" \
    -H "Accept: application/vnd.github.raw" \
    "$api/$1?ref=main" -o "$2"
}

get site/index.html "$src/index.html"
get data/index.json "$src/index.json"

# Partner watch lists are internal: keep them out even of the encrypted copy.
jq -c 'del(.bills[].partners)' "$src/index.json" > "$src/public.json"

node scripts/encrypt-tracker.mjs "$src/index.html" "$src/public.json" public/policy-tracker/tracker.enc.json
