#!/usr/bin/env bash
# Save all chats, accounts, costs, PDFs, and the search index in one file.
set -euo pipefail
umask 077 # the file holds private data, so only you can read it

[ $# = 1 ] || { echo "Usage: $0 FOLDER   (best on another disk)" >&2; exit 1; }
mkdir -p "$1"
file="$(realpath "$1")/athena-$(date +%Y-%m-%d-%H%M%S).tar.gz"
cd "$(dirname "$0")/.."

image=$(docker compose config --images postgres)
volumes=()
for service in postgres rustfs qdrant; do
  container=$(docker compose ps -aq "$service")
  [ -n "$container" ] || { echo "Start Athena first: docker compose up -d --wait" >&2; exit 1; }
  volumes+=(--volumes-from "$container:ro")
done

running=$(docker compose ps --services --status running)
finish() {
  rm -f "$file.partial"
  # shellcheck disable=SC2086 # one word for each service
  [ -z "$running" ] || docker compose start $running
}
trap finish EXIT

# Stopped, the three stores match each other, and their files are safe to copy.
docker compose stop --timeout 60
echo "Saving..."
# --init lets Ctrl+C stop tar.
docker run --rm --init --network none "${volumes[@]}" --entrypoint tar "$image" \
  -czSf - --numeric-owner -C / var/lib/postgresql data qdrant/storage >"$file.partial"
tar -tzf "$file.partial" | grep '/PG_VERSION$' >/dev/null # the file is complete, and has a database
mv "$file.partial" "$file"
echo "Saved: $file ($(du -h "$file" | cut -f1))"
