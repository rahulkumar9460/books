#!/bin/bash
# usage: tools/shot.sh <url-or-file-with-hash> <out.png> [width] [height] [theme: light|dark] [mode: quick|read]
# Renders the page in headless Chrome, saves a PNG, and prints any JS errors captured by the app (#__errors).
# Example: tools/shot.sh "index.html#/ch/05" /tmp/ch05.png 1280 3000 dark quick
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="$1"; OUT="${2:-/tmp/shot.png}"; W="${3:-1280}"; H="${4:-2000}"; THEME="${5:-}"; MODE="${6:-}"
case "$TARGET" in http*|file:*) URL="$TARGET";; *) URL="file://$HERE/$TARGET";; esac
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROFILE="$(mktemp -d)"
# pre-seed theme/mode through a tiny wrapper page when requested
if [ -n "$THEME$MODE" ]; then
  WRAP="$HERE/tools/.wrap-$$.html"
  cat > "$WRAP" <<EOT
<!DOCTYPE html><meta charset=utf-8><script>
${THEME:+localStorage.setItem('ddia:theme', JSON.stringify('$THEME'));}
${MODE:+localStorage.setItem('ddia:mode', JSON.stringify('$MODE'));}
location.replace('$URL');
</script>
EOT
  URL="file://$WRAP"
fi
"$CHROME" --headless=new --disable-gpu --allow-file-access-from-files --hide-scrollbars --no-first-run --user-data-dir="$PROFILE" \
  --window-size="$W,$H" --virtual-time-budget=6000 --screenshot="$OUT" "$URL" >/dev/null 2>&1 || true
# dump errors
ERR=$("$CHROME" --headless=new --disable-gpu --allow-file-access-from-files --no-first-run --user-data-dir="$PROFILE" --virtual-time-budget=6000 --dump-dom "$URL" 2>/dev/null | python3 -I -c "
import sys,re,html
d=sys.stdin.read()
m=re.search(r'<pre id=\"__errors\"[^>]*>(.*?)</pre>',d,re.S)
t=html.unescape(m.group(1)).strip() if m else ''
print(t if t else 'NO JS ERRORS')
")
[ -n "$WRAP" ] && rm -f "$WRAP"
rm -rf "$PROFILE"
echo "$ERR"
echo "screenshot: $OUT"
