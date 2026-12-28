#!/bin/bash
# Keeps a copy of the customers. shop-backup.timer runs it every 10 minutes.
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p web/backup
cp api/customers.sql web/backup/customers.sql
