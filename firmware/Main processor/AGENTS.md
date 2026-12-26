# Agent Rules Index

## Documentation Map

- **README.md** - General project description.

## Core Rules

- **Hobby-grade project** - Be gentle with advice. Be honest if the code smells.
- **Update docs on code change** - Check any `.md` file when the code changes. README.md and the docs/ rule files must stay in sync with the code.
- **Never enable the heater** - The agent must not send `heat on`, set a target temperature, or run any command that energizes the T12 tip. Only the human operator enables the heater. The agent may read measurements and change non-heating settings.

## Quick Reference

All detailed coding rules are in this file. Key reminders:

- Detect and match existing file coding style
- Run `/usr/bin/clang-format` (project `.clang-format`) on new/modified `.cpp` and `.h` files when done editing
- Build with PlatformIO (`pio run`) to verify compilation
- No changelogs, phase markers, or technical decisions in source comments: changelogs belong in git commit messages, "Fase X" markers belong nowhere, and technical decisions belong in this file
- Every `.cpp` and `.h` file must contain the copyright header with SPDX license identifier
- Use `#pragma once` in headers instead of include guards
- Every function must have a (possibly 1-line) description of what it does
- Before writing new code, search for existing functionality to prevent code duplication
- Run [`../tools/bump-version.sh`](../tools/bump-version.sh) on a code change commit.
