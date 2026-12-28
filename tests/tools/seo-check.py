#!/usr/bin/env python3
"""Checks what search engines and link previews read. From the repo root:

    python3 tests/tools/seo-check.py

Every page, in English (/metronome/), Spanish (/es/metronome/) and Italian
(/it/metronome/), needs: its language's title and description of shared/ui/seo.js,
its language addresses, its own canonical link, share picture and schema.org
description, and a line in sitemap.xml. Prints one line per problem, nothing when
all is well.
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
folders = [f[:-len('index.html')].strip('/') for f in files if f.count('/') <= 1 and f not in ('es/index.html', 'it/index.html')]
expected, titles = [], {}

for folder in folders:
    if folder in REDIRECTS:
        continue
    path = folder + '/' if folder else ''
    addresses = {'en': SITE + path, 'es': f'{SITE}es/{path}', 'it': f'{SITE}it/{path}', 'x-default': SITE + path}
    for lang in ('en', 'es', 'it'):
        name = addresses[lang][len(SITE) - 1:]
        url = addresses[lang]
        expected.append(url)
        file = ROOT / url[len(SITE):] / 'index.html'
        if not file.is_file():
            problems.append(f'{name}: no page (python3 tests/tools/site-lists.py writes it)')
            continue
        page = file.read_text()
        head = page[:page.index('</head>')]

        def need(ok, what):
            if not ok:
                problems.append(f'{name}: {what}')

        def meta(key):
            found = re.search(rf'<meta (?:name|property)="{key}" content="([^"]*)"', head)
            return html.unescape(found.group(1)) if found else None

        text = SEO.get(folder, {}).get(lang, {})
        need(text.get('title') and text.get('desc'), 'no title or description in seo.js')
        other = titles.setdefault((lang, text.get('title')), name)
        need(other == name, f'same title as {other}')
        title = re.search(r'<title>([^<]*)</title>', head)
        need(title and html.unescape(title.group(1)) == text.get('title'), 'title differs from seo.js')
        need(meta('og:title') == text.get('title'), 'og:title differs from seo.js')
        need(meta('description') == text.get('desc'), 'description differs from seo.js')
        need(meta('og:description') == text.get('desc'), 'og:description differs from seo.js')
        need(meta('og:url') == url, 'og:url')
        need(f'<html lang="{lang}"' in head, 'the language of the page')
        need(re.findall(r'<link rel="canonical" href="([^"]*)"', head) == [url], 'canonical link')
        links = dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', head))
        need(links == addresses, 'language addresses')
        picture = (meta('og:image') or '')
        need(picture.startswith(SITE) and (ROOT / picture[len(SITE):]).is_file(), 'share picture')
        data = re.search(r'<script type="application/ld\+json">(.*?)</script>', head, re.S)
        try:
            told = json.loads(data.group(1))
            for part in told.get('@graph', []):
                if part['@type'] == 'FAQPage':   # the same questions and answers people see on the page
                    seen = [(html.unescape(q), html.unescape(a)) for q, a in re.findall(r'<dt data-i18n="faq\w+">(.*?)</dt>\s*<dd data-i18n="faq\w+">(.*?)</dd>', page)]
                    need([(q['name'], q['acceptedAnswer']['text']) for q in part['mainEntity']] == seen, 'FAQPage differs from the questions on the page')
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
