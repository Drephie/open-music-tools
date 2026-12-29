#!/usr/bin/env python3
"""Writes the lists that browsers load the site by. Run it from the repo root
after changing any file that goes online, before the commit:

    python3 tests/tools/site-lists.py          writes them
    python3 tests/tools/site-lists.py --check  only checks what is committed (HEAD is what gets published)

1. sw.js, APP_SHELL: each file's fingerprint (the start of its SHA-256). The service
   worker saves a new version only when every file has its fingerprint. When a file
   differs from the published version (origin/main) and CACHE_NAME is still the
   published one, CACHE_NAME goes up by one.
2. Each page's <link rel="modulepreload"> lines: every module the page's script
   imports, and what those import. The browser then fetches them all at once
   instead of finding them one step at a time.
3. es/ and it/: the Spanish and Italian version of every page, from the English one
   (language_pages.py), and their lines in APP_SHELL. Never edit those by hand.
4. sitemap.xml, <lastmod>: the day each page's own file or its texts (strings.js)
   last changed, from git; today for a change not committed yet.
"""
import datetime
import hashlib
import pathlib
import posixpath
import re
import subprocess
import sys

sys.dont_write_bytecode = True   # no __pycache__ folder beside this file
import language_pages

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
CHECK = '--check' in sys.argv
ENTRY = re.compile(r"^  '([^']+)': '([0-9a-f]*)',$", re.M)
NAME = re.compile(r"^const CACHE_NAME = '(open-music-tools-v)(\d+)';", re.M)
BLOCK = re.compile(r'  <!-- Modules.*?<!-- /Modules -->\n', re.S)
IMPORT = re.compile(r"""^\s*(?:import|export)\s(?:[^'"`;]*?\sfrom\s*)?['"](\.[^'"]+)['"]""", re.M)


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True)


def read(path):
    """The file's bytes: as committed with --check, else as it is on disk."""
    if not CHECK:
        return (ROOT / path).read_bytes()
    out = git('show', 'HEAD:' + path)
    if out.returncode:
        sys.exit(f'not committed: {path}')
    return out.stdout


def imports(path, code, found):
    for spec in IMPORT.findall(re.sub(r'/\*.*?\*/', '', code, flags=re.S)):
        module = posixpath.normpath(posixpath.join(posixpath.dirname(path), spec))
        if module not in found:
            found.append(module)
            imports(module, read(module).decode(), found)
    return found


def with_modules(page, html):
    """The page with its list of modules (none for a page without a module)."""
    html = BLOCK.sub('', html)
    found = []
    for attributes, code in re.findall(r'<script type="module"([^>]*)>(.*?)</script>', html, re.S):
        src = re.search(r'src="([^"]+)"', attributes)
        if src:
            found.append(posixpath.normpath(posixpath.join(posixpath.dirname(page), src.group(1))))
            imports(found[-1], read(found[-1]).decode(), found)
        else:
            imports(page, code, found)
    if not found:
        return html
    here = posixpath.dirname(page) or '.'
    links = ''.join(f'  <link rel="modulepreload" href="{posixpath.relpath(m, here)}">\n' for m in found)
    block = f'  <!-- Modules: all fetched at once. tests/tools/site-lists.py writes this list. -->\n{links}  <!-- /Modules -->\n'
    last_style = html.rindex('<link rel="stylesheet"', 0, html.index('<body'))
    at = html.index('\n', last_style) + 1
    return html[:at] + block + html[at:]


problems = []
worker = read('sw.js').decode()
english_pages = [p for p, _ in ENTRY.findall(worker) if p.endswith('index.html') and not re.match('(es|it)/', p) and p[:-11] not in language_pages.REDIRECTS]
if not CHECK:
    for page in english_pages:   # a new page's lines, after the English one's
        for lang in language_pages.LANGS:
            if f"'{lang}/{page}'" not in worker:
                worker = re.sub(rf"^  '{re.escape(page)}': .*\n(?:  '(?:es|it)/{re.escape(page)}': .*\n)*", lambda m: m.group(0) + f"  '{lang}/{page}': '',\n", worker, flags=re.M)
files = [path for path, _ in ENTRY.findall(worker)]

for page in (f for f in files if f.endswith('.html') and not re.match('(es|it)/', f)):
    html = read(page).decode()
    right = with_modules(page, html)
    if right != html:
        if CHECK:
            problems.append(f"{page}: its list of modules")
        else:
            (ROOT / page).write_text(right)
            print('modules  ', page)

all_texts = language_pages.texts([p[:-11] for p in english_pages])
names = language_pages.addresses()
for page in english_pages:
    english = read(page).decode()
    for lang in language_pages.LANGS:
        path = f'{lang}/{page}'
        right = language_pages.language_page(english, page[:-11], lang, all_texts, names)
        if CHECK:
            if path not in files or read(path).decode() != right:
                problems.append(f'{path}: not the English page of today')
        elif not (ROOT / path).is_file() or (ROOT / path).read_text() != right:
            (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
            (ROOT / path).write_text(right)
            print('language ', path)

changed = []


def fingerprint(match):
    path, old = match.groups()
    new = hashlib.sha256(read(path)).hexdigest()[:10]
    if new != old:
        changed.append(path)
    return f"  '{path}': '{new}',"


right = ENTRY.sub(fingerprint, worker)
published = git('show', 'origin/main:sw.js').stdout.decode()
if published and ENTRY.findall(published) != ENTRY.findall(right):
    ours, theirs = NAME.search(right), NAME.search(published)
    if int(ours.group(2)) <= int(theirs.group(2)):
        if CHECK:
            problems.append(f'CACHE_NAME is still {ours.group(1)}{ours.group(2)}, the published one, but files changed')
        right = NAME.sub(lambda m: f"const CACHE_NAME = '{m.group(1)}{int(theirs.group(2)) + 1}';", right)
sitemap = read('sitemap.xml').decode()


def last_change(folder):
    """The day the page or its texts last changed. The legal pages share legal/."""
    texts = {'': 'hub/strings.js', 'mission': 'legal', 'privacy': 'legal', 'terms': 'legal'}.get(folder, f'{folder}/strings.js')
    paths = [posixpath.join(folder, 'index.html'), texts]
    if not CHECK and git('status', '--porcelain', '--', *paths).stdout:
        return datetime.date.today().isoformat()
    return git('log', '-1', '--format=%as', '--', *paths).stdout.decode().strip()


def dated(match):
    folder = re.sub('^(es|it)/', '', match.group(2)).strip('/')
    return f'{match.group(1)}\n    <lastmod>{last_change(folder)}</lastmod>'


right_map = re.sub(r'(<loc>https://openmusictools\.org/([^<]*)</loc>)(?:\s*<lastmod>[^<]*</lastmod>)?', dated, sitemap)
if right_map != sitemap:
    if CHECK:
        problems.append('sitemap.xml: its dates')
    else:
        (ROOT / 'sitemap.xml').write_text(right_map)
        print('dates     sitemap.xml')

if CHECK:
    problems += [f'{path}: its fingerprint in sw.js' for path in changed]
    if problems:
        sys.exit('not up to date: ' + '; '.join(problems))
elif right != worker:
    (ROOT / 'sw.js').write_text(right)
    print('sw.js    ', NAME.search(right).group(0)[6:], f'{len(changed)} changed file(s)')
