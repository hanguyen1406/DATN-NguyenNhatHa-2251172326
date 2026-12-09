#!/bin/sh
set -eu

MINIO_ALIAS=truyen24h
MINIO_URL=${MINIO_ENDPOINT:-http://minio:9000}
MINIO_ALIAS_USER=${MINIO_ACCESS_KEY:-minioadmin}
MINIO_ALIAS_PASSWORD=${MINIO_SECRET_KEY:-minioadmin}
MINIO_TARGET_BUCKET=${MINIO_BUCKET:-truyen24h}
FRONTEND_ORIGIN=${FRONTEND_ORIGIN:-http://localhost:3000}

mc alias set "$MINIO_ALIAS" "$MINIO_URL" "$MINIO_ALIAS_USER" "$MINIO_ALIAS_PASSWORD"
if ! mc ls "$MINIO_ALIAS/$MINIO_TARGET_BUCKET" >/dev/null 2>&1; then
  mc mb "$MINIO_ALIAS/$MINIO_TARGET_BUCKET"
fi
mc anonymous set none "$MINIO_ALIAS/$MINIO_TARGET_BUCKET"

mc cors set "$MINIO_ALIAS/$MINIO_TARGET_BUCKET" - <<EOF
<CORSConfiguration>
  <CORSRule>
    <AllowedOrigin>$FRONTEND_ORIGIN</AllowedOrigin>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedMethod>HEAD</AllowedMethod>
    <AllowedHeader>*</AllowedHeader>
    <ExposeHeader>Content-Length</ExposeHeader>
    <ExposeHeader>Content-Type</ExposeHeader>
    <ExposeHeader>ETag</ExposeHeader>
    <MaxAgeSeconds>300</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>
EOF
