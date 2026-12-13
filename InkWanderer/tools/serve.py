"""Open the exported game on a loopback-only static server."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

folder = Path(__file__).resolve().parents[1]/'build/web'
if not (folder/'index.html').is_file():
    raise SystemExit('Run python3 tools/build.py Web first.')
handler = partial(SimpleHTTPRequestHandler, directory=str(folder))
with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
    url = 'http://127.0.0.1:%d/' % server.server_port
    print(url, ' — Ctrl+C 停止本地服务器', flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
