#!/usr/bin/env bash
# Serve the site with Apache + its real .htaccess (SEOHOST runs LiteSpeed, which
# reads the same rules) and check that pages and assets load while working
# files stay closed. A broken .htaccess would otherwise take the whole site down.
#   bash scripts/check-htaccess.sh        (needs apache2 and curl)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE="$ROOT/designkopia/cosgral-agency"
TMP="$(mktemp -d)"
PORT="${HTACCESS_PORT:-8099}"
MODS=/usr/lib/apache2/modules
# As root Apache must drop to an unprivileged user; as a normal user it just runs.
RUN_AS=""
if [[ $EUID -eq 0 ]]; then RUN_AS=$'User www-data\nGroup www-data'; fi
trap 'apache2 -f "$TMP/httpd.conf" -k stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT

cat >"$TMP/httpd.conf" <<CONF
ServerRoot /etc/apache2
ServerName localhost
Listen 127.0.0.1:$PORT
PidFile $TMP/httpd.pid
DefaultRuntimeDir $TMP
Mutex file:$TMP default
ErrorLog $TMP/error.log
LoadModule mpm_event_module $MODS/mod_mpm_event.so
LoadModule authz_core_module $MODS/mod_authz_core.so
LoadModule rewrite_module $MODS/mod_rewrite.so
LoadModule dir_module $MODS/mod_dir.so
LoadModule mime_module $MODS/mod_mime.so
TypesConfig /etc/mime.types
$RUN_AS
DocumentRoot "$SITE"
<Directory "$SITE">
  AllowOverride All
  Require all granted
</Directory>
CONF

apache2 -f "$TMP/httpd.conf" -t
apache2 -f "$TMP/httpd.conf" -k start
for _ in $(seq 1 20); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.25; done

fail=0
expect() {
  local want="$1" url="$2" got
  got="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT$url")"
  if [[ "$got" == "$want" ]]; then echo "ok   $got $url"; else echo "FAIL $got (want $want) $url"; fail=1; fi
}

# The site
for url in / /index.html /portfolio.html /o-nas.html /privacy-policy.html /uslugi/systemy-crm.html \
  /portfolio-strona-mj.html /robots.txt /sitemap.xml /llms.txt /contact.php /i18n/copy.json \
  /portfolio-media/graphics/manifest.json /vendor/three-0.170.0.module.min.js /touch-feel.js; do
  expect 200 "$url"
done
expect 301 /portfolio
expect 301 /o-nas
# Every file a public page references must load
while IFS= read -r url; do expect 200 "$url"; done < <(
  cd "$SITE" && grep -ohE '(src|href)="[^"#?]+\.(js|css|json|webp|jpg|png|svg|mp4|woff2)' index.html portfolio.html o-nas.html \
    | sed -E 's/^(src|href)="//' | grep -vE '^(https?:)?//' | sort -u | sed 's#^#/#'
)
# Working files stay closed
for url in /test_all_modes.py /preview-server.py /PLAN-PRZEBUDOWY-V3.md /efekty.txt /layout-plan.json \
  /inspo/ /test-output/ /archive/ /cg-mitosis/ /scripts/generate-cube-field.py; do
  expect 403 "$url"
done
for url in /index-v2.html /index_stable.html /efekty-lab.html /inspo.html; do expect 410 "$url"; done

if [[ $fail -ne 0 ]]; then echo "--- apache error log"; tail -20 "$TMP/error.log"; exit 1; fi
echo ".htaccess check passed."
