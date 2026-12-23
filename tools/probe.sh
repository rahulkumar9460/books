#!/bin/bash
# Drive the page like a user (click buttons, move sliders…) in headless Chrome, then print a result and save a screenshot.
# usage: tools/probe.sh "<page>#<route>" <probe.js> [out.png] [theme] [mode]
#   probe.js is the BODY of an async function. Available variables: win, doc (the app's window/document), sleep(ms).
#   Return a string/JSON; it is printed after "PROBE_RESULT". JS errors are printed after "APP_ERRORS".
# Example probe.js:
#   doc.querySelector('.w-btn').click(); await sleep(300);
#   return doc.querySelector('.w-out').innerText;
# Example: tools/probe.sh "index.html#/lab/quorum" /tmp/p.js /tmp/p.png light
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="$1"; PROBE="$2"; OUT="${3:-/tmp/probe.png}"; THEME="${4:-light}"; MODE="${5:-read}"
case "$TARGET" in http*|file:*) URL="$TARGET";; *) URL="file://$HERE/$TARGET";; esac
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
WRAP="$HERE/tools/.probe-$$.html"
cat > "$WRAP" <<EOT
<!DOCTYPE html><meta charset=utf-8><body style="margin:0">
<iframe id="f" style="width:1280px;height:1400px;border:0"></iframe><pre id="out" style="display:none"></pre>
<script>
localStorage.setItem('ddia:theme', JSON.stringify('$THEME')); localStorage.setItem('ddia:mode', JSON.stringify('$MODE'));
const f=document.getElementById('f'), out=document.getElementById('out');
f.onload=async()=>{
  const win=f.contentWindow, doc=f.contentDocument; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  await sleep(200);
  let res='';
  try{ const r=await (async()=>{
$(cat "$PROBE")
  })(); res='PROBE_RESULT '+(typeof r==='string'?r:JSON.stringify(r)); }catch(e){ res='PROBE_ERROR '+(e&&e.stack||e); }
  const er=doc.getElementById('__errors');
  out.textContent=res+'\nAPP_ERRORS: '+((er&&er.textContent)||'none');
};
f.src="$URL";
</script>
EOT
PROFILE="$(mktemp -d)"
FLAGS="--headless=new --disable-gpu --allow-file-access-from-files --no-first-run --hide-scrollbars --user-data-dir=$PROFILE"
"$CHROME" $FLAGS --window-size=1280,1400 --virtual-time-budget=15000 --screenshot="$OUT" "file://$WRAP" >/dev/null 2>&1 || true
"$CHROME" $FLAGS --virtual-time-budget=15000 --dump-dom "file://$WRAP" 2>/dev/null | python3 -I -c "
import sys,re,html
d=sys.stdin.read()
m=re.search(r'<pre id=\"out\"[^>]*>(.*?)</pre>',d,re.S)
print(html.unescape(m.group(1)).strip() if m else 'NO OUTPUT (page did not load?)')
"
rm -f "$WRAP"; rm -rf "$PROFILE"
echo "screenshot: $OUT"
