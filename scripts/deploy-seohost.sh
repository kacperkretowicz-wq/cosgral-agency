#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/designkopia/cosgral-agency"
HOST="${COSGRAL_FTP_HOST:-h109.seohost.pl}"
USER="${COSGRAL_FTP_USER:-srv118385}"
PASS="${COSGRAL_FTP_PASS:-${FTP_PASSWORD:-}}"
REMOTE="${COSGRAL_FTP_REMOTE:-/domains/cosgral.pl/public_html/}"

if [[ -z "$PASS" ]]; then
  echo "Ustaw COSGRAL_FTP_PASS (hasło FTP SEOHOST) i uruchom ponownie." >&2
  exit 1
fi

if ! command -v lftp >/dev/null 2>&1; then
  echo "Brak lftp — zainstaluj: brew install lftp" >&2
  exit 1
fi

echo "Deploy $SRC/ -> $USER@$HOST:$REMOTE"

# Trailing slash on SRC = contents into REMOTE (no nested cosgral-agency/)
lftp -u "$USER","$PASS" "$HOST" <<LFTP
set ftp:ssl-allow no
set net:timeout 30
set net:max-retries 3
mirror -R --verbose --parallel=4 \
  --exclude-glob .DS_Store --exclude-glob .git* \
  --exclude-glob test-output/ --exclude-glob archive/ --exclude-glob inspo/ \
  --exclude-glob cg-mitosis/ --exclude-glob scripts/ --exclude-glob .backup*/ \
  --exclude-glob node_modules/ \
  --exclude-glob *.py --exclude-glob *.pyc --exclude-glob *.md --exclude-glob *.sh \
  --exclude-glob efekty.txt --exclude-glob layout-plan.json \
  --exclude-glob White_cube_logo_animation_*.mp4 \
  --exclude-glob index-v2.html --exclude-glob index-v3.html --exclude-glob index_stable.html \
  --exclude-glob index-bg-test.html --exclude-glob index-hero-video-test.html \
  --exclude-glob efekty-lab.html --exclude-glob inspo.html --exclude-glob inspo-gallery.html \
  --exclude-glob background-mockups-preview.html --exclude-glob Qwen_html_*.html \
  "$SRC/" "$REMOTE"
bye
LFTP

echo "Deploy zakończony."
