#!/usr/bin/env python3
"""Debloat-TV's names on Glasshouse text, as the rebrand commit (6851373c)
applied them, for merging a Glasshouse release:

  scripts/rebrand-upstream.py FILE...        rewrite files in place
  scripts/rebrand-upstream.py --stdin PATH   filter stdin (PATH picks the rules)

"Glasshouse" as a name becomes "Debloat-TV", its links and package id become
this repository's, and the launcher API's global becomes DebloatTV. Left as
they are: lower-case internal ids and settings keys (glasshouse.*), the
backup and picture-settings formats, the credit lines, native/ and LICENSE.

In a merge, apply it to Glasshouse's side (and the merge base) of each
conflicted file before a three-way merge, so only real conflicts remain, and
to every file the release changed (docs/development/testing.md).
"""
import re
import sys

SKIP_PREFIXES = ('native/',)
SKIP_FILES = {'LICENSE'}
CREDIT = '[Glasshouse](https://github.com/rorygallagher2024/glasshouse)'

URLS = [
    (re.compile(r'rorygallagher2024\.github\.io/glasshouse(?![-\w])'), 'edocsil90.github.io/Debloat-TV'),
    (re.compile(r'raw\.githubusercontent\.com/rorygallagher2024/glasshouse/'), 'raw.githubusercontent.com/Edocsil90/Debloat-TV/'),
    # Links to Glasshouse's own issues, pull requests and discussions stay theirs.
    (re.compile(r'github\.com/rorygallagher2024/glasshouse(?![-\w]|/(?:issues|pull|discussions)/\d)'), 'github.com/Edocsil90/Debloat-TV'),
    (re.compile(r'rorygallagher2024%2Fglasshouse%2F'), 'Edocsil90%2FDebloat-TV%2F'),
    (re.compile(r'io\.github\.rorygallagher2024\.lg-webos-dashboard'), 'io.github.edocsil90.debloat-tv'),
    (re.compile(r'blueprints/automation/glasshouse/'), 'blueprints/automation/debloat-tv/'),
    (re.compile(r'blueprints%2Fautomation%2Fglasshouse%2F'), 'blueprints%2Fautomation%2Fdebloat-tv%2F'),
]
API = [
    (re.compile(r'window\.Glasshouse(?![A-Za-z0-9_])'), 'window.DebloatTV'),
    (re.compile(r'(?<![A-Za-z0-9_$.])Glasshouse\.(?=[a-z_])'), 'DebloatTV.'),
]
NAME = re.compile(r'(?:(?<![A-Za-z0-9_$./-])|(?<=\\n))Glasshouse(?![A-Za-z0-9_]|-Android)')
ANCHOR = re.compile(r'(\]\([^)\s]*#[^)\s]*?)glasshouse(?=[-)])')
# Only the names of downloaded files; the formats inside them stay, so old backups still load.
FILES = re.compile(r"(?<=['`])glasshouse-(picture'|backup-\$\{)")
SV_GENITIVE = re.compile(r'(?<![A-Za-z0-9_$./-])Glasshouses(?![A-Za-z0-9_])')


def skipped(path):
    return path in SKIP_FILES or path.startswith(SKIP_PREFIXES)


def rebrand_line(line, path):
    if CREDIT in line or 'Rory Gallagher' in line:
        return line
    for rx, to in URLS:
        line = rx.sub(to, line)
    for rx, to in API:
        line = rx.sub(to, line)
    line = ANCHOR.sub(r'\1debloat-tv', line)
    line = FILES.sub(lambda m: 'debloat-tv-' + m.group(1), line)
    if path.endswith('sv.json'):
        line = SV_GENITIVE.sub('Debloat-TV:s', line)
    return NAME.sub('Debloat-TV', line)


def rebrand_text(text, path):
    if skipped(path):
        return text
    return ''.join(rebrand_line(l, path) for l in text.splitlines(True))


if __name__ == '__main__':
    if sys.argv[1] == '--stdin':
        sys.stdout.write(rebrand_text(sys.stdin.read(), sys.argv[2]))
    else:
        for p in sys.argv[1:]:
            try:
                s = open(p, encoding='utf-8').read()
            except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
                continue
            n = rebrand_text(s, p)
            if n != s:
                open(p, 'w', encoding='utf-8').write(n)
                print('rebranded', p)
