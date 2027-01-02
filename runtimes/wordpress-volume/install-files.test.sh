#!/bin/bash
# Host regression run by make agent-gate on Linux and macOS.
# Uses Bash 3.2+, standard BSD/GNU utilities and the gate's Python 3.
# Run with: bash runtimes/wordpress-volume/install-files.test.sh
set -eu
fixture=$(mktemp -d "${TMPDIR:-/tmp}/wp-files.XXXXXXXX")
trap 'rm -rf "$fixture"' EXIT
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
python3 - "$file" <<'PYTHON'
import os, stat, sys
if stat.S_IMODE(os.stat(sys.argv[1]).st_mode) != 0o440:
    sys.exit("expected mode 0440")
PYTHON
ln "$file" "$fixture/original"
publish
test "$file" -ef "$fixture/original"
cmp "$file" "$stage/nested/file"

printf '%s' extra > "$stage/another"
printf '%s' different > "$stage/nested/file"
expect_conflict
test "$(cat "$file")" = sample
# Use matching bytes so the link itself must cause the rejection.
printf '%s' sample > "$stage/nested/file"
mv "$volume/nested" "$fixture/saved"
ln -s "$fixture/saved" "$volume/nested"
expect_conflict
test "$(cat "$fixture/saved/file")" = sample
