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
from pathlib import Path
import subprocess
import sys
import urllib.request

os.chdir("dist")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("model/gltf-binary", ".glb")
def present(url):
    print("Vice Drag · " + url)
    if "--test" in sys.argv:
        return
    # The autoplay flag must only apply to the local game's Chrome instance.
    # A running desktop Chrome would otherwise reuse its existing policy.
    if "--browser" not in sys.argv:
        for applications in (Path("/Applications"), Path.home() / "Applications"):
            chrome = applications / "Google Chrome.app/Contents/MacOS/Google Chrome"
            if chrome.is_file() and os.access(chrome, os.X_OK):
                profile = Path.home() / "Library/Application Support/Vice Drag/Chrome"
                profile.mkdir(mode=0o700, parents=True, exist_ok=True)
                subprocess.Popen([str(chrome), "--app=" + url, "--user-data-dir=" + str(profile),
                                  "--autoplay-policy=no-user-gesture-required",
                                  "--no-first-run", "--no-default-browser-check"],
                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL, start_new_session=True)
                return
    if subprocess.call(["open", "-a", "Google Chrome", url]) != 0:
        subprocess.call(["open", url])

index = Path("index.html").read_bytes()
for port in range(4281, 4291):
    url = "http://127.0.0.1:%s/" % port
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", port), http.server.SimpleHTTPRequestHandler)
    except OSError:
        try:
            with urllib.request.urlopen(url, timeout=.6) as response:
                if "--test" not in sys.argv and response.geturl() == url and response.read(len(index) + 1) == index:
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
