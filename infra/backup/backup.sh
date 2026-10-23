#!/bin/sh
# Backup diário do Postgres para o R2 (mantém 30 dias). Roda em loop dentro do container.
set -eu
: "${DATABASE_URL:?}" "${S3_ENDPOINT:?}" "${S3_ACCESS_KEY_ID:?}" "${S3_SECRET_ACCESS_KEY:?}"
BACKUP_BUCKET="${BACKUP_BUCKET:-${S3_BUCKET}-backups}"
export AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=auto
# DATABASE_URL aponta para "localhost" no .env de desenvolvimento; dentro do compose o host é "postgres".
DB_URL=$(echo "$DATABASE_URL" | sed 's#@localhost:#@postgres:#')

while true; do
  stamp=$(date -u +%Y-%m-%dT%H%M%SZ)
  file="/tmp/db-$stamp.dump"
  if pg_dump --format=custom --no-owner "$DB_URL" -f "$file"; then
    aws --endpoint-url "$S3_ENDPOINT" s3 cp "$file" "s3://$BACKUP_BUCKET/db/$stamp.dump" --only-show-errors
    echo "backup ok: $stamp"
    cutoff=$(date -u -d "@$(( $(date +%s) - 30*86400 ))" +%Y-%m-%d 2>/dev/null || echo "")
    if [ -n "$cutoff" ]; then
      aws --endpoint-url "$S3_ENDPOINT" s3 ls "s3://$BACKUP_BUCKET/db/" | awk '{print $4}' | while read -r key; do
        [ "${key%%T*}" \< "$cutoff" ] && aws --endpoint-url "$S3_ENDPOINT" s3 rm "s3://$BACKUP_BUCKET/db/$key" --only-show-errors || true
      done
    fi
  else
    echo "backup FALHOU: $stamp" >&2
  fi
  rm -f "$file"
  sleep 86400
done
