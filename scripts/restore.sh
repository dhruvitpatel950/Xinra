#!/usr/bin/env bash
# Replace everything in Athena with a file from backup.sh.
set -euo pipefail

[ $# = 1 ] && [ -f "$1" ] || { echo "Usage: $0 BACKUP_FILE" >&2; exit 1; }
file=$(realpath "$1")
cd "$(dirname "$0")/.."

image=$(docker compose config --images postgres)
# Another PostgreSQL version would ignore the old files and start with an empty database.
docker run --rm -i --network none --entrypoint bash "$image" -o pipefail -c \
  'tar -tz | grep -x "var/lib/postgresql/$PG_MAJOR/docker/PG_VERSION" >/dev/null' <"$file" ||
  { echo "This file is damaged, or it does not fit this version of Athena. Nothing changed." >&2; exit 1; }

echo "This deletes all chats, accounts, costs, and PDFs that are in Athena now."
echo "Then it restores $file"
read -rp 'Type "replace" to continue: ' answer
[ "$answer" = replace ] || { echo "Nothing changed."; exit 1; }

trap 'echo "The restore is not complete. Do not use Athena. Fix the problem, then run this command again." >&2' ERR
docker compose stop --timeout 60
docker compose create --no-recreate postgres rustfs qdrant
volumes=()
for service in postgres rustfs qdrant; do
  volumes+=(--volumes-from "$(docker compose ps -aq "$service")")
done
docker run --rm -i --network none "${volumes[@]}" --entrypoint bash "$image" -ec \
  'find /var/lib/postgresql /data /qdrant/storage -mindepth 1 -delete
   tar -xzSpf - --numeric-owner -C /' <"$file"

# The database keeps the password from the backup, but .env can have a new one.
docker compose up -d --wait postgres
docker compose exec -T postgres psql -qU athena -v ON_ERROR_STOP=1 <<'SQL'
\getenv password POSTGRES_PASSWORD
ALTER USER athena PASSWORD :'password';
SQL
docker compose up -d --build --wait
echo "Restored. Open http://localhost:8000"
