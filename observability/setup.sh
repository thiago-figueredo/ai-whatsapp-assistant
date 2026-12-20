#!/bin/sh
# Runs before Data Prepper creates its indexes, because a policy attaches only to new indexes.
set -eu

status=$(curl -s -o /dev/null -w '%{http_code}' -X PUT \
  -H 'Content-Type: application/json' \
  --data-binary @/retention-policy.json \
  http://opensearch:9200/_plugins/_ism/policies/telemetry-retention)

case "$status" in
  201 | 409) echo "Retention policy is in place" ;;
  *) echo "Retention policy failed with HTTP $status" >&2 && exit 1 ;;
esac
