#!/usr/bin/env python3
"""Brings new bug reports from the inbox (inbox/worker.js) into bug-reports.txt.

    python3 inbox/pull.py

bug-reports.txt is at the top of the repo and is never saved in git or put
online: it holds other people's words. New reports are added at the end. When
one is dealt with, change its "[ ]" to "[x]": the next run deletes it, as the
Privacy page promises, and keeps only its "id:" line, so that it isn't brought
in again. Reports still marked "[ ]" are never touched.
The address of the inbox is INBOX in shared/ui/bug-report.js; the key is in
~/.config/open-music-tools/bug-inbox.key.
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'bug-reports.txt'
KEY = Path.home() / '.config/open-music-tools/bug-inbox.key'


def get(address, key):
    # curl reads the key from its input, so it never shows in the list of running programs.
    done = subprocess.run(['curl', '-sS', '--fail', '--max-time', '30', '-K', '-', address],
                          input=f'header = "Authorization: Bearer {key}"\n', capture_output=True, text=True)
    if done.returncode:
        sys.exit(f'The inbox did not answer: {done.stderr.strip()}')
    return json.loads(done.stdout)


def entry(report):
    # Every line of a report is indented, so nothing written in one can pass for a heading or an id.
    inside = lambda s: '\n'.join('    ' + line for line in s.splitlines())
    when = re.sub(r'^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d).*', r'\1 \2:\3 UTC', report['id'])
    return f"[ ] {when}\nid: {report['id']}\n\n{inside(report['text'])}\n\n{inside(report['details'])}\n\n{'=' * 72}\n\n"


def without_done(text):
    # From a "[x]" heading to its closing line. If that line is missing the report is left alone, so the next one is never taken with it.
    return re.sub(r'^\[[xX]\] .*\nid: (\S+)\n(?:(?!\[.\] |={72}$).*\n)*={72}\n+', r'id: \1\n\n', text, flags=re.M)


def delete_done():
    text = OUT.read_text() if OUT.exists() else ''
    kept = without_done(text)
    if kept != text:
        spare = OUT.with_suffix('.txt.new')   # swapped in whole, so a stop halfway loses nothing
        spare.write_text(kept)
        spare.replace(OUT)


def main():
    delete_done()   # first, so it happens without a connection too
    inbox = re.search(r"INBOX = '([^']*)'", (ROOT / 'shared/ui/bug-report.js').read_text()).group(1)
    if not inbox:
        sys.exit('No inbox yet: INBOX in shared/ui/bug-report.js is empty.')
    key, ids, cursor = KEY.read_text().strip(), [], ''
    while cursor is not None:
        page = get(f'{inbox}?cursor={cursor}', key)
        ids += page['ids']
        cursor = page['cursor']
    have = set(re.findall(r'^id: (\S+)$', OUT.read_text(), re.M)) if OUT.exists() else set()
    new = [i for i in ids if i not in have]
    for i in new:
        report = get(inbox + i, key)
        with OUT.open('a') as f:
            f.write(entry(report))
    waiting = len(re.findall(r'^\[ \] ', OUT.read_text(), re.M)) if OUT.exists() else 0
    print(f'{len(new)} new, {waiting} to look at in {OUT.name}')


if __name__ == '__main__':
    main()
