"""Local static dashboard server."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from zdi.config import DATA_DIR, DIST_DIR, ROOT_DIR


class DashboardHandler(SimpleHTTPRequestHandler):
    """Serve the UI, with the data directory at /data/ as in the deployed site."""

    def __init__(self, *args, data_dir: Path = DATA_DIR, **kwargs) -> None:
        self.data_dir = data_dir
        super().__init__(*args, **kwargs)

    def translate_path(self, path: str) -> str:
        if not path.startswith("/data/"):
            return super().translate_path(path)
        ui_dir = self.directory
        self.directory = str(self.data_dir)
        try:
            return super().translate_path(path.removeprefix("/data"))
        finally:
            self.directory = ui_dir


def serve(port: int = 8080, directory: Path | None = None, data_dir: Path = DATA_DIR) -> None:
    directory = directory or (DIST_DIR if DIST_DIR.exists() else ROOT_DIR / "ui")
    handler = partial(DashboardHandler, directory=str(directory), data_dir=data_dir)
    httpd = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"Serving {directory} at http://127.0.0.1:{port} (data from {data_dir})")
    httpd.serve_forever()
