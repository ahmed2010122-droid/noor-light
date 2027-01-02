#!/bin/sh
# Publishes the accounts program (hesab/) and the store program (matjari/) as their own workers from this repository's Cloudflare build.
# Cloudflare's build normally lets a build publish only the worker it is connected to. The owner agreed to lift that check for these
# commands; the two variables are cleared here and nowhere else, so noor-light itself is still checked.
# Whatever happens here never stops noor-light from being published.
[ "$WORKERS_CI" = 1 ] && [ "$WORKERS_CI_BRANCH" = main ] || exit 0
root="$(dirname "$0")/.."
( cd "$root/hesab" || exit 0
  grep -q '^name = "hesab"$' wrangler.toml || { echo 'hesab: unexpected name, not published'; exit 0; }
  env -u WRANGLER_CI_OVERRIDE_NAME -u WRANGLER_CI_MATCH_TAG npx --yes wrangler@4.177.0 deploy --name hesab $HESAB_ARGS || echo 'hesab: not published' )
( cd "$root/matjari" || exit 0
  grep -q '^name = "matjari"$' wrangler.toml || { echo 'matjari: unexpected name, not published'; exit 0; }
  env -u WRANGLER_CI_OVERRIDE_NAME -u WRANGLER_CI_MATCH_TAG npx --yes wrangler@4.177.0 deploy --name matjari || echo 'matjari: not published' )
exit 0
