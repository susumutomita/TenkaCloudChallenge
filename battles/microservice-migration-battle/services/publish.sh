#!/bin/bash
# Builds one service from the files on this server, restarts it here, and stores its image in
# Amazon ECR, where Lambda and ECS take it from.
set -euo pipefail

service="${1:-}"
case "$service" in
  users | orders | catalog) ;;
  *) echo "Usage: sudo $0 users|orders|catalog" >&2; exit 2 ;;
esac

cd "$(dirname "$0")"
. ./server.env

last="$(cat ".version-$service" 2>/dev/null || echo 0)"
version="$((last + 1))"
image="$IMAGES-$service:v$version"

docker compose build --quiet "$service"
docker compose --progress quiet up --detach --wait nginx "$service"
# nginx looks up the address of a service only when it reads its settings.
docker compose exec -T nginx nginx -s reload 2>/dev/null

# Docker warns here on every sign-in that it keeps the password in a file. Only a failure matters.
if ! answer="$(aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "${IMAGES%%/*}" 2>&1)"; then
  echo "$answer" >&2
  exit 1
fi
docker tag "shop-$service" "$image"
docker push --quiet "$image" >/dev/null
echo "$version" > ".version-$service"

echo "The new image is ready:"
echo "$image"
