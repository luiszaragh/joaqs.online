#!/usr/bin/env bash
# Checks the live site from the outside, the way a visitor reaches it.
#
#     .github/scripts/smoke-site.sh https://joaqs.online [full commit sha]
#
# With a commit it also proves that THIS build is what visitors get, and that
# the cache headers site.yml sets arrived. It only sends GET requests, and none
# of them counts as a view (that needs ?count=1).
#
# EXPECT_HEADERS overrides the list of security headers that must be present.
set -euo pipefail

base=${1:?usage: smoke-site.sh <base url> [commit sha]}
commit=${2:-}
headers=${EXPECT_HEADERS:-strict-transport-security x-content-type-options x-frame-options referrer-policy}
wait_seconds=${WAIT_SECONDS:-120}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

ok()   { echo "ok    $1"; }
fail() { echo "::error title=Smoke test::$1"; failures=$((failures + 1)); }

# Leaves the status in $status, the body in $work/body and the headers, in lower
# case, in $work/head. A network error becomes status 000, never an early exit.
get() {
  : > "$work/body"; : > "$work/head.raw"
  status=$(curl -sS --max-time 20 --retry 2 -D "$work/head.raw" -o "$work/body" -w '%{http_code}' "$base$1") || status=000
  tr '[:upper:]' '[:lower:]' < "$work/head.raw" | tr -d '\r' > "$work/head"
}

# --- the home page, and which build it is ------------------------------------
deadline=$((SECONDS + wait_seconds))
while :; do
  get /
  if [ "$status" = 200 ] && { [ -z "$commit" ] || grep -q "commit/$commit" "$work/body"; }; then
    ok "home page is 200${commit:+ and was built from ${commit:0:7}}"
    break
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then
    if [ "$status" = 200 ]; then
      fail "the home page is up but still serves another build than ${commit:0:7}"
    else
      fail "the home page returned $status"
    fi
    break
  fi
  sleep 5
done
cp "$work/body" "$work/home"

# New headers reach the edges a little after CloudFront accepts them.
has_headers() {
  local header
  for header in $headers; do grep -q "^$header:" "$work/head" || return 1; done
}
until has_headers || [ "$SECONDS" -ge "$deadline" ]; do sleep 5; get /; done

for header in $headers; do
  if grep -q "^$header:" "$work/head"; then ok "header $header"; else fail "the home page has no $header header"; fi
done

if [ -n "$commit" ]; then
  # A browser that keeps an old page would ask for files this deploy deleted.
  if grep -q '^cache-control:.*max-age=0' "$work/head"; then
    ok "pages are revalidated"
  else
    fail "the home page can be cached by browsers: $(grep '^cache-control' "$work/head" || echo 'no cache-control header')"
  fi

  asset=$(grep -oE '/_astro/[^"]+\.(css|js)' "$work/home" | sed -n 1p || true)
  if [ -z "$asset" ]; then
    fail "the home page loads no file from /_astro/"
  else
    get "$asset"
    if [ "$status" = 200 ] && grep -q '^cache-control:.*immutable' "$work/head"; then
      ok "$asset is 200 and immutable"
    else
      fail "$asset returned $status, $(grep '^cache-control' "$work/head" || echo 'no cache-control header')"
    fi
  fi
fi

# --- one project page ---------------------------------------------------------
# Taken from the home page, so renaming a project cannot leave a stale path here.
# It also exercises the CloudFront function that turns /x/ into /x/index.html.
project=$(grep -oE 'href="/projects/[^"#?]+"' "$work/home" | sed -n '1s/^href="\(.*\)"$/\1/p' || true)
if [ -z "$project" ]; then
  fail "the home page links to no project page"
else
  get "$project"
  if [ "$status" = 200 ]; then ok "$project is 200"; else fail "$project returned $status"; fi
fi

# --- the view counter ---------------------------------------------------------
# It answers 200 with nulls when its table is unreachable, so read the number.
get /api/views
if [ "$status" = 200 ] && grep -qE '"total": ?[0-9]+' "$work/body"; then
  ok "/api/views returns a number"
else
  fail "/api/views returned $status without a total: the pages are fine, the function or its table is not"
fi

if [ "$failures" -gt 0 ]; then
  echo "$failures check(s) failed"
  exit 1
fi
echo "all checks passed"
