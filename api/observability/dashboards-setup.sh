#!/bin/sh
set -eu

create_index_pattern() {
  status=$(curl -s -o /dev/null -w '%{http_code}' -X POST \
    -H 'Content-Type: application/json' -H 'osd-xsrf: true' \
    -d "{\"attributes\":{\"title\":\"$1*\",\"timeFieldName\":\"$2\"}}" \
    "http://opensearch-dashboards:5601/api/saved_objects/index-pattern/$1")

  case "$status" in
    200 | 409) echo "Index pattern $1* is in place" ;;
    *) echo "Index pattern $1* failed with HTTP $status" >&2 && exit 1 ;;
  esac
}

create_index_pattern logs-otel-v1 time
create_index_pattern otel-v1-apm-span startTime

status=$(curl -s -o /dev/null -w '%{http_code}' -X POST \
  -H 'Content-Type: application/json' -H 'osd-xsrf: true' \
  --data-binary @/app-logs-search.json \
  'http://opensearch-dashboards:5601/api/saved_objects/search/app-logs?overwrite=true')

case "$status" in
  200) echo "Saved search App logs is in place" ;;
  *) echo "Saved search App logs failed with HTTP $status" >&2 && exit 1 ;;
esac
