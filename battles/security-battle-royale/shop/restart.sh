#!/bin/bash
# Tries out api/api.py, then restarts the API with it. A program that cannot start changes nothing.
set -euo pipefail
cd "$(dirname "$0")"

if ! problem="$(docker compose --progress quiet run --rm --no-deps -T api python -c 'import api' 2>&1)"; then
  echo "$problem" | tail -5
  echo "api.py has a mistake. The old program goes on running."
  exit 1
fi
docker compose --progress quiet up --detach --wait --no-deps --force-recreate api
echo "The API runs with the new program."
