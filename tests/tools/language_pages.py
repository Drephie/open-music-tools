"""Writes a page's Spanish or Italian version (/es/metronome/, /it/metronome/) from
the English one. site-lists.py runs it: never edit a page in es/ or it/ by hand.

The new page is the same page, one folder deeper: the same scripts and styles (their
addresses get one more ../), with the texts of strings.js and seo.js already in it,
so search engines and link previews read them without running any script. Links to
other pages stay as they are, so they lead to the same language's pages.
"""
import html
import json
import pathlib
import posixpath
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'
SITE = 'https://openmusictools.org/'
LANGS = ('es', 'it')
LOCALES = {'en': 'en_US', 'es': 'es_ES', 'it': 'it_IT'}
REDIRECTS = {'pitch-detector'}   # only sends people on: no page of its own in each language
NOTE = '<!-- Written by tests/tools/site-lists.py from the English page: change that one, never this file. -->\n'


def texts(folders):
    """{ seo, pages } from the JavaScript files (tests/tools/page-strings.js)."""
    run = subprocess.run([JSC, '-m', 'tests/tools/page-strings.js', '--', *[f or 'home' for f in folders]], cwd=ROOT, capture_output=True, text=True)
    if run.returncode or not run.stdout.startswith('{'):
        raise SystemExit('page-strings.js: ' + (run.stdout + run.stderr)[:500])
    return json.loads(run.stdout)


def addresses():
    """The names page.js puts in the texts ({patreon}, {repo}…)."""
    code = (ROOT / 'shared/ui/page.js').read_text()
    find = lambda name: re.search(rf"export const {name} = '([^']+)'", code).group(1)
    return {'patreon': find('PATREON_URL'), 'instagram': find('DESIGNER_URL'), 'tiktok': find('TIKTOK_URL'), 'repo': find('REPO_URL')}


def once(pattern, value, page):
    page, n = re.subn(pattern, lambda m: m.group(1) + value + m.group(2), page, count=1, flags=re.S)
    if n != 1:
        raise SystemExit(f'language_pages.py: not found in the page: {pattern}')
    return page


def deeper(page, folder, lang):
    """Every script, style and picture address, seen from /lang/folder/."""
    here = posixpath.join(lang, folder)

    def moved(address):
        if re.match(r'[a-z]+:|[/#]|$', address):
            return address
        return posixpath.relpath(posixpath.normpath(posixpath.join(folder, address)), here)

    def tag(match):
        return re.sub(r'(\s(?:href|src|data-liquid)=")([^"]*)(")', lambda m: m.group(1) + moved(m.group(2)) + m.group(3), match.group(0))

    page = re.sub(r'<(?:link|script|img|source|video|audio|iframe)\s[^>]*>', tag, page)
    # Choordination's code is inside its page.
    code = lambda m: m.group(1) + re.sub(r"""^(\s*import\s(?:[^'";]*?\sfrom\s*)?['"])(\.[^'"]+)""", lambda i: i.group(1) + './' * (not moved(i.group(2)).startswith('.')) + moved(i.group(2)), m.group(2), flags=re.M)
    return re.sub(r'(<script type="module">)(.*?)(?=</script>)', code, page, flags=re.S)


def translated(page, strings, names):
    """Fills data-i18n and data-i18n-aria as i18n.js does. A text with a name only the
    page knows (the legal pages' owner) is left for the page to fill in."""
    def text(key):
        value = strings.get(key)
        if value is None:
            return None
        for name, address in names.items():
            value = value.replace('{' + name + '}', address)
        return None if re.search(r'\{\w+\}', value) else value

    def aria(match):
        value = text(match.group(1))
        tag = match.group(0)
        return tag if value is None else re.sub(r'(\saria-label=")[^"]*', lambda m: m.group(1) + html.escape(value), tag)

    page = re.sub(r'<[a-z][^>]*\sdata-i18n-aria="([^"]+)"[^>]*>', aria, page)
    out, at = [], 0
    for start in re.finditer(r'<([a-z][a-z0-9]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>', page):
        if start.start() < at:
            continue
        depth, value = 1, text(start.group(2))
        for t in re.compile(rf'<(/?){start.group(1)}\b[^>]*>').finditer(page, start.end()):
            depth += -1 if t.group(1) else 1
            if not depth:
                break
        if depth:
            raise SystemExit(f'language_pages.py: <{start.group(1)} data-i18n="{start.group(2)}"> is never closed')
        if value is not None:
            out += [page[at:start.end()], value]
            at = t.start()
    return ''.join(out) + page[at:]


def described(data, folder, lang, words):
    """The schema.org description: known texts translated, addresses of this language."""
    if isinstance(data, list):
        return [described(d, folder, lang, words) for d in data]
    if not isinstance(data, dict):
        return data
    out = {}
    for key, value in data.items():
        if key in ('name', 'text', 'description') and value in words:
            value = words[value]
        elif key == 'url' and data.get('@type') in ('WebApplication', 'ListItem', 'WebPage'):
            value = value.replace(SITE, f'{SITE}{lang}/', 1)
        else:
            value = described(value, folder, lang, words)
        out[key] = value
    return out


def language_page(english, folder, lang, all_texts, names):
    seo = all_texts['seo'][folder]
    strings = all_texts['pages'][folder or 'home']
    mine, theirs = seo[lang], seo['en']
    path = folder + '/' if folder else ''
    attr = lambda s: html.escape(s, quote=True)

    page = deeper(english, folder, lang)
    head, body = page.split('</head>', 1)
    scripts = body.index('<script type="module"')
    body = translated(body[:scripts], {**strings['en'], **strings[lang]}, names) + body[scripts:]
    if mine.get('about') and 'id="seo-about"' in body:
        body = once(r'(<p id="seo-about"[^>]*>).*?(</p>)', html.escape(mine['about'], quote=False), body)

    head = head.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + NOTE, 1)
    head = once(r'(<html lang=")en(")', lang, head)
    head = once(r'(<title>).*?(</title>)', html.escape(mine['title'], quote=False), head)
    for key, value in (('name="description', mine['desc']), ('property="og:title', mine['title']), ('property="og:description', mine['desc']),
                       ('property="og:url', f'{SITE}{lang}/{path}'), ('property="og:locale', LOCALES[lang])):
        head = once(rf'(<meta {key}" content=")[^"]*(")', attr(value), head)
    head = head.replace(f'<meta property="og:locale:alternate" content="{LOCALES[lang]}">', '<meta property="og:locale:alternate" content="en_US">', 1)
    head = once(r'(<link rel="canonical" href=")[^"]*(")', f'{SITE}{lang}/{path}', head)

    # English text -> this language's, for the schema.org names and descriptions.
    words = {v: strings[lang][k] for k, v in strings['en'].items() if k in strings[lang] and isinstance(v, str)}
    words.update({theirs[k]: mine[k] for k in theirs if k in mine})
    data = re.search(r'<script type="application/ld\+json">(.*?)</script>', head, re.S)
    told = described(json.loads(data.group(1)), folder, lang, words)
    if told.get('@type') == 'WebApplication':
        told['inLanguage'] = lang
    return head[:data.start(1)] + json.dumps(told, ensure_ascii=False).replace('</', '<\\/') + head[data.end(1):] + '</head>' + body
