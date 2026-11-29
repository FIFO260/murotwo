#!/usr/bin/env bash
# One-time setup for the Robot Framework suite: a local virtualenv with the locked dependencies, then the
# Browser library's own Node side (its pinned Playwright) and Chromium. Needs uv (https://docs.astral.sh/uv/)
# and Node. Run from anywhere: robot/setup.sh
set -euo pipefail
cd "$(dirname "$0")"

uv venv --python 3.13 .venv
uv pip sync --python .venv/bin/python requirements.txt
.venv/bin/rfbrowser init chromium
echo "Robot Framework suite ready — run it with: npm run test:robot (next dev must be running)"
