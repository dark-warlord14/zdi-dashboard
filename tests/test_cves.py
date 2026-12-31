import json

from zdi.models import AdvisoryDetail, PublishedAdvisory
from zdi.scraper import write_public_data


def test_cached_detail_gets_the_cves_from_the_list_row(tmp_path):
    record = PublishedAdvisory(
        zdi_id="ZDI-26-001", cve="CVE-2026-1111, CVE-2026-2222", published_date="2026-01-01", title="t", url="u"
    )
    detail = AdvisoryDetail(
        zdi_id="ZDI-26-001", title="t", source_url="u", cve="CVE-2026-1111", search_text="t CVE-2026-1111"
    )

    for _ in range(2):
        write_public_data(tmp_path, [record], [], {"ZDI-26-001": detail})

    saved = json.loads((tmp_path / "advisories" / "2026.json").read_text(encoding="utf-8"))["ZDI-26-001"]
    assert saved["cve"] == "CVE-2026-1111"
    assert saved["cves"] == ["CVE-2026-1111", "CVE-2026-2222"]
    assert saved["search_text"] == "t CVE-2026-1111 CVE-2026-2222"
    index = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))[0]
    assert index["cve"] == "CVE-2026-1111, CVE-2026-2222"
    assert index["cves"] == ["CVE-2026-1111", "CVE-2026-2222"]


def test_records_without_cve_have_an_empty_list():
    detail = AdvisoryDetail(zdi_id="ZDI-26-002", title="t", source_url="u")
    assert detail.cve is None
    assert detail.cves == []
