import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="node is not installed")


def run_components(expression: str):
    """Evaluate an expression against ui/js/components.js and return the JSON result."""
    script = (
        "const fs = require('fs'); const vm = require('vm');"
        f"const src = fs.readFileSync({json.dumps(str(ROOT / 'ui' / 'js' / 'components.js'))}, 'utf8');"
        "const Components = vm.runInNewContext(src + '; Components');"
        f"console.log(JSON.stringify({expression}));"
    )
    out = subprocess.run([NODE, "-e", script], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def test_unscored_advisories_are_not_in_the_low_band():
    bands = run_components("[null, '', undefined, 'n/a', 0, 3.9, 4, 7, 9.8].map(s => Components.cvssBand(s))")
    assert bands == ["unknown", "unknown", "unknown", "unknown", "low", "low", "medium", "high", "critical"]


def test_zdi_ids_sort_numerically():
    ids = run_components(
        "['ZDI-26-999', 'ZDI-26-1285', 'ZDI-26-998', 'ZDI-25-1300'].sort((a, b) => Components.compareValues(a, b))"
    )
    assert ids == ["ZDI-25-1300", "ZDI-26-998", "ZDI-26-999", "ZDI-26-1285"]


def test_iso_dates_and_numbers_still_sort_correctly():
    dates = run_components(
        "['2026-12-18', '2026-02-08', '', '2025-12-31'].sort((a, b) => Components.compareValues(a, b))"
    )
    assert dates == ["", "2025-12-31", "2026-02-08", "2026-12-18"]
    assert run_components("[9.8, 7, 10].sort((a, b) => Components.compareValues(a, b))") == [7, 9.8, 10]


def test_top_vendors_are_chosen_by_count_not_by_name():
    top = run_components("Components.topEntries({Adobe: 5, Apple: 7, Microsoft: 1990, Zyxel: 9}, 2)")
    assert top == [["Microsoft", 1990], ["Zyxel", 9]]


def test_year_chart_keeps_every_year_in_order():
    years = run_components("Components.sortedEntries({'2026': 3, '2005': 1, '2017': 2}).map(e => e[0])")
    assert years == ["2005", "2017", "2026"]


def test_charts_no_longer_take_the_first_twelve_keys():
    app_js = (ROOT / "ui" / "js" / "app.js").read_text(encoding="utf-8")
    assert "Object.entries(data).slice(0, 12)" not in app_js
    assert "Components.topEntries(stats.by_vendor, 12)" in app_js
