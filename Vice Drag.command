#!/bin/zsh
set -eu
cd -- "$(/usr/bin/dirname "$0")"
if [[ ! -f dist/index.html ]]; then
  npm run build
fi
exec /usr/bin/env python3 -u - "$@" <<'PY'
import http.server
import mimetypes
import os
import subprocess
import sys
import urllib.request

os.chdir("dist")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("model/gltf-binary", ".glb")
def present(url):
    print("Vice Drag · " + url)
    if "--test" not in sys.argv:
        if subprocess.call(["open", "-a", "Google Chrome", url]) != 0:
            subprocess.call(["open", url])

for port in range(4281, 4291):
    url = "http://127.0.0.1:%s/" % port
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", port), http.server.SimpleHTTPRequestHandler)
    except OSError:
        try:
            with urllib.request.urlopen(url, timeout=.6) as response:
                if "--test" not in sys.argv and b"<title>VICE DRAG" in response.read(2048):
                    present(url)
                    sys.exit(0)
        except OSError:
            pass
        continue
    present(url)
    print("Oyun açıkken bu pencereyi açık bırak. Sunucuyu kapatmak için Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
    break
else:
    sys.exit("Yerel sunucu için boş bağlantı noktası bulunamadı.")
PY
