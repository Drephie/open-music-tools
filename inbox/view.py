#!/usr/bin/env python3
"""Drephie's inbox: messages from the contact form and bug reports, on one page.

    python3 inbox/view.py

Brings in what is new (inbox/pull.py), then writes inbox.html at the top of the
repo from bug-reports.txt and opens it. Like bug-reports.txt it holds other
people's words: never saved in git or put online, and everything in it is
written as plain text, never as HTML. To delete one that is dealt with, change
its "[ ]" to "[x]" in bug-reports.txt and run this again.
"""
import html, re, subprocess, sys, textwrap, time, webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPORTS, PAGE = ROOT / 'bug-reports.txt', ROOT / 'inbox.html'
RULE = '=' * 72


def entries(text):
    for block in text.split(f'\n{RULE}\n'):
        head = re.search(r'^\[(.)\] (.+)\nid: \S+\n\n', block, re.M)
        if not head:
            continue
        # Every line of what was sent is indented, so the first empty line ends the message.
        words, _, details = block[head.end():].partition('\n\n')
        yield {'done': head[1] != ' ', 'when': head[2], 'words': textwrap.dedent(words).strip(), 'details': textwrap.dedent(details).strip()}


def card(e):
    more = f'<details><summary>What came with it</summary><pre>{html.escape(e["details"])}</pre></details>' if e['details'] else ''
    return f'<article class="{"done" if e["done"] else ""}"><time>{html.escape(e["when"])}{" · done" if e["done"] else ""}</time><p>{html.escape(e["words"])}</p>{more}</article>'


def page(found, checked):
    found = sorted(found, key=lambda e: (e['done'], [-ord(c) for c in e['when']]))   # open first, newest first
    contact = [e for e in found if e['details'].startswith('Contact form')]
    bugs = [e for e in found if e not in contact]
    column = lambda title, list_: f'<section><h2>{title} <span>{sum(not e["done"] for e in list_)}</span></h2>{"".join(map(card, list_)) or "<p>Nothing yet.</p>"}</section>'
    return f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>OMT inbox</title><style>
body {{ margin: 0; padding: 24px; background: #0c131b; color: #eef4f9; font: 16px/1.5 system-ui, sans-serif; }}
main {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px; max-width: 1100px; margin: 0 auto; align-items: start; }}
h2 span {{ font-size: 14px; padding: 2px 10px; border-radius: 99px; background: #9adbff; color: #08202f; }}
article {{ margin-bottom: 12px; padding: 16px; border-radius: 16px; background: #1b2734; }}
article.done {{ opacity: 0.5; }}
time {{ font-size: 13px; opacity: 0.7; }}
p {{ margin: 6px 0; white-space: pre-wrap; overflow-wrap: anywhere; }}
pre {{ white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }}
header {{ max-width: 1100px; margin: 0 auto 8px; font-size: 14px; opacity: 0.8; }}
</style></head><body><header>{html.escape(checked)} This page doesn’t update by itself: for newer messages, double-click Open Inbox again. A message can take a minute to arrive.</header><main>{column("Messages", contact)}{column("Bug reports", bugs)}</main></body></html>
'''


def main():
    checked = time.strftime('Checked on %d %B at %H:%M.')
    if subprocess.run([sys.executable, str(ROOT / 'inbox/pull.py')]).returncode:
        checked = 'The inbox could not be reached: this is what was already here.'
        print(checked)
    PAGE.write_text(page(list(entries(REPORTS.read_text() if REPORTS.exists() else '')), checked))
    webbrowser.open(PAGE.as_uri())


if __name__ == '__main__':
    main()
