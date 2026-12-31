from pathlib import Path

from zdi.server import DashboardHandler


def resolve(path: str, ui: Path, data: Path) -> Path:
    handler = DashboardHandler.__new__(DashboardHandler)  # no socket needed
    handler.directory = str(ui)
    handler.data_dir = data
    return Path(handler.translate_path(path))


def test_data_urls_come_from_the_data_directory(tmp_path):
    ui, data = tmp_path / "ui", tmp_path / "data"

    assert resolve("/data/stats.json", ui, data) == data / "stats.json"
    assert resolve("/data/advisories/2026.json?v=1", ui, data) == data / "advisories" / "2026.json"
    assert resolve("/js/app.js", ui, data) == ui / "js" / "app.js"
    assert resolve("/skill.md", ui, data) == ui / "skill.md"


def test_data_urls_cannot_leave_the_data_directory(tmp_path):
    ui, data = tmp_path / "ui", tmp_path / "data"

    for path in ("/data/../secret", "/data/%2e%2e/%2e%2e/secret", "/data/..%2f..%2fsecret"):
        assert resolve(path, ui, data).is_relative_to(data)
