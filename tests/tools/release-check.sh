#!/bin/bash
# The terminal part of the release check (.claude/skills/release-check/SKILL.md).
# From the repo root:   bash tests/tools/release-check.sh
# Runs the JavaScriptCore tests, then checks the files that go online: the
# service worker's list, outside addresses (no trackers or ads, https only),
# credits and licenses, links between pages, and personal details.
# Prints one line per check, then a summary; exits non-zero when one fails.
# The browser part (tests/*.html, tests/release-check.html) is in the skill.

cd "$(dirname "$0")/../.." || exit 2
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
FAILED=0
pass() { echo "pass  $1"; }
fail() { echo "FAIL  $1"; FAILED=$((FAILED + 1)); }
check() { if [ -z "$2" ]; then pass "$1"; else fail "$1: $(echo "$2" | head -12 | tr '\n' ' ')"; fi; }

# The files that go online: everything in git except the tests, specs, notes and
# files GitHub Pages only reads. choordination/sw.js only removes itself from old installs.
# robots.txt, sitemap.xml and the share pictures are for search engines and link previews: not cached offline.
SITE=$(git ls-files | grep -vE '^(tests|specs|inbox|\.claude|\.github)/|\.md$|^(LICENSE|CNAME|\.nojekyll|\.gitignore|robots\.txt|sitemap\.xml)$|/share\.jpg$|^shared/fonts/OFL-|^shared/vendor/[^/]+/(LICENSE[^/]*|[A-Z-]+NOTE\.txt)$|^choordination/sw\.js$')
# Third-party code kept as it came (shared/vendor/, credited in README.md) is left out of the
# address checks: its license comments name http addresses that are never loaded.
TEXT=$(echo "$SITE" | grep -E '\.(html|js|css|json|svg)$' | grep -v '^shared/vendor/')

echo "== Tests (JavaScriptCore)"
for t in theory song-guide ear-trainer pitch instrument-tuner pitch-detector pitch-training hands intervle falls-flat jam-machine bpm-key-finder harmony-trainer music-theory key-speed-changer vocal-splitter karaoke-maker chord-finder learn-a-song stems lyrics progress strings; do
  case $t in strings) f=tests/tools/run-strings-check.js ;; *) f=tests/tools/run-$t-test.js ;; esac
  if out=$("$JSC" -m "$f" 2>&1); then pass "$f"; else fail "$f: $(echo "$out" | grep -E 'FAIL|Error' | head -5 | tr '\n' ' ')"; fi
done

echo "== Service worker"
SHELL_LIST=$(awk '/const APP_SHELL = \{/{f=1;next} f&&/\};/{f=0} f' sw.js | sed -E "s/^ *'([^']*)':.*/\1/")
# The chord, vocals and words models and the piano's recordings have their own cache (MODEL_FILES in sw.js), filled when they are used.
check "every site file is in APP_SHELL" "$(comm -23 <(echo "$SITE" | grep -vE '^sw\.js$|^shared/vendor/(onnxruntime|lv-chordia|beat-this|sc-former|bs-polarformer|whisper|salamander)/[^/]+\.(wasm|mjs|onnx|json|mp3)$' | sort) <(echo "$SHELL_LIST" | sort))"
missing_shell_files() {
  echo "$SHELL_LIST" | while read -r f; do
    [ -f "$f" ] || echo "$f"
  done
}
check "every APP_SHELL file exists" "$(missing_shell_files)"
# What is committed is what gets published. Without this a new version is never installed, or pages load step by step.
check "sw.js has every file's fingerprint and a new CACHE_NAME, and every page its list of modules (else: python3 tests/tools/site-lists.py, then commit)" "$(python3 tests/tools/site-lists.py --check 2>&1)"
CACHE=$(sed -nE "s/^const CACHE_NAME = '([^']+)';/\1/p" sw.js)
LAST=$(git tag --list 'release-*' --sort=-creatordate | head -1)
if [ -z "$LAST" ]; then
  pass "CACHE_NAME is $CACHE (first release: nothing to compare with)"
else
  OLD=$(git show "$LAST:sw.js" | sed -nE "s/^const CACHE_NAME = '([^']+)';/\1/p")
  CHANGED=$(git diff --name-only "$LAST" HEAD -- $(echo "$SITE" | grep -v '^sw\.js$'))
  if [ -n "$CHANGED" ] && [ "$CACHE" = "$OLD" ]; then
    fail "CACHE_NAME is still $CACHE since $LAST, but cached files changed: $(echo "$CHANGED" | head -5 | tr '\n' ' ')"
  else
    pass "CACHE_NAME $OLD ($LAST) -> $CACHE"
  fi
fi

echo "== Home page and old addresses"
# The five sections, top to bottom (Drephie, 2026-12-18), then Coming soon.
check "home page sections: Daily games, Instruments, Courses, Tools, Coming soon" "$( [ "$(grep -o -E '<h2 id="(group-[a-z]+|soon-heading)"' index.html | sed -E 's/<h2 id="//; s/"//' | tr '\n' ' ')" = 'group-daily group-instruments group-courses group-tools soon-heading ' ] || echo 'wrong sections or order')"
CARDS=$(grep -o -E '<a class="tool-card" href="[^"]+"' index.html | sed -E 's/.*href="//; s/"//; s#/$##' | sort)
# Every tool page has one card, and no card is there twice; /pitch-detector/ is only a redirect to Pitch Detection's Graph view.
TOOL_DIRS=$(echo "$SITE" | grep -E '^[a-z-]+/index\.html$' | cut -d/ -f1 | grep -v -x -E 'mission|privacy|terms|pitch-detector|es|it' | sort)
check "every tool page has one card on the home page" "$(diff <(echo "$TOOL_DIRS") <(echo "$CARDS") | head -6)"
check "/pitch-detector/ and /vocal-tuner/ both still open (the old one redirects to ?view=graph)" "$(grep -q 'url=../vocal-tuner/?view=graph' pitch-detector/index.html && grep -q "location.replace" pitch-detector/index.html && [ -f vocal-tuner/index.html ] || echo 'missing redirect')"
check "Pitch Detection is named the same on the home page, the page and its search texts in en, es and it" "$(for w in 'pitchDet: "Pitch Detection"' 'pitchDet: "Detección de tono"' "pitchDet: \"Rilevamento dell’intonazione\""; do grep -q -F "$w" hub/strings.js || echo "hub: $w"; done; for w in 'title: "Pitch Detection"' 'title: "Detección de tono"' "title: \"Rilevamento dell’intonazione\""; do grep -q -F "$w" vocal-tuner/strings.js || echo "tool: $w"; done)"

echo "== Search engines"
check "every page has its search tags and its three addresses in sitemap.xml" "$(python3 tests/tools/seo-check.py 2>&1)"

echo "== No trackers, no ads, https only"
TRACKERS='google-analytics|googletagmanager|gtag\(|doubleclick|googlesyndication|adsbygoogle|adservice|facebook\.(net|com/tr)|fbq\(|hotjar|clarity\.ms|plausible\.io|matomo|piwik|mixpanel|amplitude\.com|segment\.(io|com)|sentry\.io|cloudflareinsights|sendBeacon|umami\.is|usefathom|analytics\.tiktok\.com|ttq\.(load|track|page)|analytics\.js'
check "no tracker or ad code" "$(echo "$TEXT" | xargs grep -n -i -E "$TRACKERS" 2>/dev/null)"
# Addresses the pages load from (anything else is a link people tap, never loaded by itself).
# www.youtube-nocookie.com: the BPM & Key Finder's player, only after a pasted link (Drephie, 2026-11-24).
# bugs.openmusictools.workers.dev: our bug inbox (inbox/worker.js), only when someone presses Send (Drephie, 2026-12-15).
LOADS='bugs.openmusictools.workers.dev|cdnjs.cloudflare.com|cdn.jsdelivr.net|storage.googleapis.com|www.youtube-nocookie.com'
# tonejs.github.io: the Tone.js credit (Harmony Trainer), and sw.js moving recordings saved before v146.
# Our own address and schema.org are names in the search tags (canonical, hreflang, share picture), never loaded.
# www.azlyrics.com: a search for the song's words, only when its link is opened (Drephie, 2026-12-28).
LINKS='www.azlyrics.com|patreon.com|instagram.com|www.tiktok.com|github.com|archive.org|creativecommons.org|essentia.upf.edu|www.gnu.org|www.w3.org|openmusictools.org|schema.org|signalsmith-audio.co.uk|lame.sourceforge.io|onnxruntime.ai|tonejs.github.io'
HOSTS=$(echo "$TEXT" | xargs grep -h -o -E 'https?://[a-zA-Z0-9.-]+' 2>/dev/null | sed -E 's#https?://##' | sort -u)
check "only known outside addresses ($LOADS; links: $LINKS)" "$(echo "$HOSTS" | grep -v -x -E "$LOADS|$LINKS|localhost")"
check "the piano comes from our own copy" "$(echo "$TEXT" | grep -v '^sw\.js$' | xargs grep -n 'tonejs\.github\.io/audio' 2>/dev/null)"
check "nothing loaded over plain http" "$(echo "$TEXT" | xargs grep -n -E 'http://' 2>/dev/null | grep -v -E 'http://www\.w3\.org/|http://localhost')"
check "every outside <script src> has an SRI hash" "$(echo "$TEXT" | grep '\.html$' | xargs grep -n -E '<script[^>]+src="https' | grep -v 'integrity=')"
check "no font service (fonts come from shared/fonts/)" "$(echo "$TEXT" | xargs grep -n -E 'fonts\.(googleapis|gstatic)|use\.typekit|fonts\.bunny' 2>/dev/null)"

echo "== Credits and licenses"
check "LICENSE is the AGPL-3.0" "$(grep -q 'GNU AFFERO GENERAL PUBLIC LICENSE' LICENSE 2>/dev/null || echo missing)"
check "CNAME is openmusictools.org, .nojekyll is there" "$( [ "$(cat CNAME 2>/dev/null)" = openmusictools.org ] || echo CNAME; [ -f .nojekyll ] || echo .nojekyll)"
# Every page that plays the Salamander piano (it imports shared/sound.js) credits it, CC BY 3.0.
PIANO_PAGES=$(for f in $(echo "$TEXT" | grep -v -E '^(es|it)/' | grep -E '/[a-z-]+\.js$|^(choordination|chordigits)/index\.html$'); do grep -l -E "from ['\"]\.\./shared/sound\.js['\"]|shared/sound\.js" "$f"; done | grep -v '^shared/' | cut -d/ -f1 | sort -u)
check "Salamander piano credited where it plays ($(echo $PIANO_PAGES))" "$(for d in $PIANO_PAGES; do grep -q -s 'Salamander' "$d/strings.js" "$d/index.html" || echo "$d"; done)"
check "every font has its OFL license" "$(for w in shared/fonts/*.woff2; do n=$(basename "$w" | sed -E 's/\.woff2$//; s/-//g'); [ -f "shared/fonts/OFL-$n.txt" ] || echo "$w"; done)"
check "README credits Salamander, Tone.js, MediaPipe, Essentia.js and the fonts" "$(for w in Salamander Tone.js MediaPipe Essentia.js 'Open Font License'; do grep -q "$w" README.md || echo "$w"; done)"

echo "== Links between pages"
missing_links() {
  for f in $(echo "$TEXT" | grep '\.html$'); do
    d=$(dirname "$f")
    grep -o -E '(href|src)="[^"#{:]+"' "$f" | sed -E 's/^(href|src)="//; s/"$//' | while read -r u; do
      p="$d/${u%%\?*}"
      case $u in
        */) p="${p}index.html" ;;
      esac
      [ -e "$p" ] || echo "$f -> $u"
    done
  done
}
check "every local href and src exists" "$(missing_links)"

echo "== Personal details"
check "no computer folder names in the files" "$(git grep -n -I '/Users/' -- . ':!tests/tools/release-check.sh' | head -5)"
check "every saved version uses the private GitHub address" "$(git log --format='%ae%n%ce' | sort -u | grep -v -x '200639400+Drephie@users.noreply.github.com')"
check "no .DS_Store files saved" "$(git ls-files | grep -i 'ds_store')"

echo
if [ "$FAILED" -eq 0 ]; then echo "All terminal checks pass. Now the browser part (see the skill)."; else echo "$FAILED check(s) failed."; fi
exit $((FAILED > 0))
