#!/bin/sh
set -eu
problem_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
exec python3 "$problem_dir/fridge.py" deploy
