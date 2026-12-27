#!/usr/bin/env python3
"""Checks what search engines and link previews read. From the repo root:

    python3 tests/tools/seo-check.py

Every page needs: the title and description of shared/ui/seo.js (English in the
page, Spanish and Italian there), its language addresses, share picture and
schema.org description, no fixed canonical link, and three addresses in
sitemap.xml. Prints one line per problem, nothing when all is well.
"""
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
SITE = 'https://openmusictools.org/'
REDIRECTS = {'pitch-detector'}  # sends people to /vocal-tuner/, so it has a canonical link of its own

problems = []
source = (ROOT / 'shared/ui/seo.js').read_text()
block = source[source.index('export const SEO = ') + len('export const SEO = '):]
SEO = json.JSONDecoder().raw_decode(block)[0]
sitemap = (ROOT / 'sitemap.xml').read_text()
listed = re.findall(r'<loc>([^<]*)</loc>', sitemap)

files = subprocess.run(['git', 'ls-files', 'index.html', '*/index.html'], cwd=ROOT, capture_output=True, text=True).stdout.split()
folders = [f[:-len('index.html')].strip('/') for f in files if f.count('/') <= 1]
expected, titles = [], {}

for folder in folders:
    if folder in REDIRECTS:
        continue
    name = folder or 'home'
    url = SITE + (folder + '/' if folder else '')
    page = (ROOT / folder / 'index.html').read_text()
    head = page[:page.index('</head>')]

    def need(ok, what):
        if not ok:
            problems.append(f'{name}: {what}')

    def meta(key):
        found = re.search(rf'<meta (?:name|property)="{key}" content="([^"]*)"', head)
        return html.unescape(found.group(1)) if found else None

    texts = SEO.get(folder, {})
    for lang in ('en', 'es', 'it'):
        text = texts.get(lang, {})
        need(text.get('title') and text.get('desc'), f'no {lang} title or description in seo.js')
        title = text.get('title')
        need(titles.get(title, name) == name, f'same {lang} title as {titles.get(title)}')
        titles[title] = name
    english = texts.get('en', {})
    title = re.search(r'<title>([^<]*)</title>', head)
    need(title and html.unescape(title.group(1)) == english.get('title'), 'title differs from seo.js')
    need(meta('og:title') == english.get('title'), 'og:title differs from seo.js')
    need(meta('description') == english.get('desc'), 'description differs from seo.js')
    need(meta('og:description') == english.get('desc'), 'og:description differs from seo.js')
    need(meta('og:url') == url, 'og:url')
    need('rel="canonical"' not in head, 'a fixed canonical link (seo.js adds the right one)')

    addresses = {'en': url, 'es': url + '?lang=es', 'it': url + '?lang=it', 'x-default': url}
    links = dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', head))
    need(links == addresses, 'language addresses')
    expected += [addresses['en'], addresses['es'], addresses['it']]

    picture = (meta('og:image') or '')
    need(picture.startswith(SITE) and (ROOT / picture[len(SITE):]).is_file(), 'share picture')
    data = re.search(r'<script type="application/ld\+json">(.*?)</script>', head, re.S)
    try:
        json.loads(data.group(1))
    except (AttributeError, ValueError):
        need(False, 'schema.org description missing or broken')

problems += [f'sitemap.xml lacks {u}' for u in expected if u not in listed]
problems += [f'sitemap.xml has {u}, not a page' for u in listed if u not in expected]
problems += [f'sitemap.xml has {u} twice' for u in sorted(set(listed)) if listed.count(u) > 1]
# A tool that sets the tab's title itself replaces the search title (the Jam Machine did until 2026-12-27).
scripts = subprocess.run(['git', 'ls-files', '*.js'], cwd=ROOT, capture_output=True, text=True).stdout.split()
for f in scripts:
    if not f.startswith(('shared/', 'tests/')) and re.search(r'document\.title\s*=[^=]', (ROOT / f).read_text()):
        problems.append(f'{f}: sets document.title (only seo.js and page.js may)')
if problems:
    sys.exit('\n'.join(problems))
