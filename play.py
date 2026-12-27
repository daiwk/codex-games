#!/usr/bin/env python3
"""Run the included Web games locally using only the Python standard library."""
import argparse
import errno
import functools
import gzip
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "sites" / "wenfeng-web" / "dist"
STORM = ROOT / "sites" / "storm-run"
ORBIT = ROOT / "sites" / "orbit-strike"


class GameHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".json": "application/json",
        ".wasm": "application/wasm",
        ".gz": "application/gzip",
        ".otf": "font/otf",
        ".webp": "image/webp",
        ".glb": "model/gltf-binary",
    }

    def end_headers(self):
        # Revalidate local edits; .gz files are decoded by the game's loader.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, "Not found")
        return None

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            # A browser may cancel a large asset download when its tab closes.
            pass


def verify_assets(full=False):
    if DIST in (STORM, ORBIT):
        title = "Storm Run" if DIST == STORM else "Orbit Strike"
        manifest = json.loads((DIST / "manifest.json").read_text(encoding="utf-8"))
        for name, spec in manifest.items():
            file = DIST / name
            if not file.is_file() or file.stat().st_size != spec["bytes"]:
                raise ValueError(f"Missing or incomplete {title} file: {name}")
            if full and hashlib.sha256(file.read_bytes()).hexdigest() != spec["sha256"]:
                raise ValueError(f"{title} checksum mismatch: {name}")
        return
    for name in ("index.html", "index.js", "web-app.js", "web.css", "assets-manifest.json"):
        if not (DIST / name).is_file():
            raise ValueError("Missing game file: " + name + ". Download the complete repository first.")
    manifest = json.loads((DIST / "assets-manifest.json").read_text(encoding="utf-8"))
    for name in ("index.wasm", "index.pck"):
        asset = manifest["assets"][name]
        chunks = asset.get("chunks") or [{"file": asset["file"], "bytes": asset["download_bytes"]}]
        packed = bytearray() if full else None
        downloaded = 0
        for chunk in chunks:
            file = (DIST / chunk["file"]).resolve()
            if file.parent != DIST.resolve() or not file.is_file():
                raise ValueError("Missing game asset: " + chunk["file"])
            if file.stat().st_size != chunk["bytes"]:
                raise ValueError("Incomplete game asset: " + chunk["file"] + ". Download it again.")
            downloaded += file.stat().st_size
            if full:
                data = file.read_bytes()
                if chunk.get("sha256") and hashlib.sha256(data).hexdigest() != chunk["sha256"]:
                    raise ValueError("Game asset checksum mismatch: " + chunk["file"])
                packed.extend(data)
        if downloaded != asset["download_bytes"]:
            raise ValueError("Incomplete game asset: " + name)
        if full:
            data = gzip.decompress(packed)
            if len(data) != asset["decoded_bytes"] or hashlib.sha256(data).hexdigest() != asset["sha256"]:
                raise ValueError("Game asset checksum mismatch: " + name)


def main():
    global DIST
    parser = argparse.ArgumentParser(description=__doc__)
    titles = {"duel": "Wenfeng - Duel of Blades", "rpg": "Changban - Zhao Yun RPG",
              "storm": "Storm Run", "orbit": "Orbit Strike"}
    parser.add_argument("--game", choices=titles, default="duel", help="Game to start (default: duel)")
    parser.add_argument("--port", type=int, help="Local port (default: 8000, or a free port if busy; 0 picks a free port)")
    parser.add_argument("--no-browser", action="store_true", help="Print the URL without opening a browser")
    parser.add_argument("--check", action="store_true", help="Verify the selected game's assets and exit")
    args = parser.parse_args()
    DIST = ROOT / "sites" / ("changban-rpg" if args.game == "rpg" else "wenfeng-web") / "dist"
    if args.game == "storm":
        DIST = STORM
    elif args.game == "orbit":
        DIST = ORBIT
    if args.port is not None and not 0 <= args.port <= 65535:
        parser.error("--port must be between 0 and 65535")
    try:
        verify_assets(full=args.check)
        if args.check:
            print("Game assets verified (sizes and SHA256).")
            return 0
        handler = functools.partial(GameHandler, directory=str(DIST))
        try:
            server = ThreadingHTTPServer(("127.0.0.1", 8000 if args.port is None else args.port), handler)
        except OSError as error:
            busy_codes = (errno.EADDRINUSE, getattr(errno, "WSAEADDRINUSE", errno.EADDRINUSE))
            if args.port is not None or error.errno not in busy_codes:
                raise
            server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    except (OSError, ValueError, KeyError, EOFError) as error:
        print("Unable to start game: " + str(error), file=sys.stderr)
        return 1

    with server:
        url = "http://127.0.0.1:" + str(server.server_port) + "/"
        print(titles[args.game], flush=True)
        print("Open: " + url, flush=True)
        print("Press Ctrl+C to stop the local server.", flush=True)
        if not args.no_browser:
            timer = threading.Timer(0.3, lambda: webbrowser.open(url))
            timer.daemon = True
            timer.start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nLocal game server stopped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
