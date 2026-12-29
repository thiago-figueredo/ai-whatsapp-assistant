#!/usr/bin/env bash
# Usage: bash scripts/seed-production.sh <phone_number_id> <+business_phone>
# Run one time, on an empty database.
set -euo pipefail
cd "$(dirname "$0")/.."

PHONE_NUMBER_ID=${1:-}
BUSINESS_PHONE=${2:-}
if [[ ! $PHONE_NUMBER_ID =~ ^[0-9]+$ || ! $BUSINESS_PHONE =~ ^\+[0-9]+$ ]]; then
  echo "Usage: bash scripts/seed-production.sh <phone_number_id> <+business_phone>" >&2
  exit 1
fi

read -rsp "Railway Postgres DATABASE_PUBLIC_URL: " PROD_URL; echo
read -rsp "Railway API CREDENTIALS_ENCRYPTION_KEY: " PROD_KEY; echo
TOKEN=$(grep -m1 '^DATAFY_API_TOKEN=' .env | cut -d= -f2- | tr -d "\"'\r")

if [[ -z $PROD_URL || ${#PROD_KEY} -lt 32 || $TOKEN != sk_live_* ]]; then
  echo "Need a database URL, a key with 32+ characters and DATAFY_API_TOKEN (sk_live_...) in .env." >&2
  exit 1
fi
if [[ $PROD_URL == *.railway.internal* ]]; then
  echo "This is the private URL. Use DATABASE_PUBLIC_URL from the Postgres service." >&2
  exit 1
fi
export PROD_URL PROD_KEY TOKEN

# psql runs in the local Postgres container, so the machine does not need a psql install.
{
  sed -e "s/PHONE_NUMBER_ID/$PHONE_NUMBER_ID/" -e "s/+5511999999999/$BUSINESS_PHONE/" db/seed.example.sql
  echo "SELECT c.external_id, c.phone_number, b.name, pgp_sym_decrypt(c.provider_token, :'key') = :'token' AS token_ok FROM channels c JOIN businesses b ON b.id = c.business_id;"
} | docker compose exec -T -e PROD_URL -e PROD_KEY -e TOKEN postgres \
  sh -c 'psql "$PROD_URL" -v ON_ERROR_STOP=1 -v key="$PROD_KEY" -v token="$TOKEN"'
