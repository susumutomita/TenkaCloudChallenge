#!/bin/bash
# Run with: bash runtimes/wordpress-volume/install-files.test.sh
set -eu
fixture=$(mktemp -d)
trap 'rm -rf -- "$fixture"' EXIT
stage=$fixture/stage
volume=$fixture/volume
mkdir -p "$stage/nested" "$volume"
printf '%s' sample > "$stage/nested/file"
printf '%s' keep > "$volume/unrelated"

publish() {
  bash "$(dirname "$0")/install-files.sh" "$stage" "$volume"
}
expect_conflict() {
  if publish 2>"$fixture/error"; then
    echo "expected a volume conflict" >&2
    exit 1
  fi
  grep -q 'WordPress volume conflict' "$fixture/error"
  test ! -e "$volume/another"
  test "$(cat "$volume/unrelated")" = keep
}

publish
file=$volume/nested/file
test "$(stat -c %a "$file")" = 440
ln "$file" "$fixture/original"
publish
test "$file" -ef "$fixture/original"
cmp "$file" "$stage/nested/file"

printf '%s' extra > "$stage/another"
printf '%s' different > "$stage/nested/file"
expect_conflict
test "$(cat "$file")" = sample
mv "$volume/nested" "$fixture/saved"
ln -s "$fixture/saved" "$volume/nested"
expect_conflict
test "$(cat "$fixture/saved/file")" = sample
