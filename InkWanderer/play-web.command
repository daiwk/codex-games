#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -f build/web/index.html ]; then
    python3 tools/build.py Web
fi
exec python3 tools/serve.py
