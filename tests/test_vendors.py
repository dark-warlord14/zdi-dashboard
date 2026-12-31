import json

from zdi.models import PublishedAdvisory, UpcomingAdvisory
from zdi.scraper import write_public_data
from zdi.stats import build_stats
from zdi.vendors import split_vendor


def published(number: int, vendor: str) -> PublishedAdvisory:
    return PublishedAdvisory(zdi_id=f"ZDI-26-{number:03d}", vendor=vendor, title="t", url="u")


def test_split_vendor_splits_lists_but_keeps_names_intact():
    assert split_vendor("Hewlett-Packard, IBM, Sun Microsystems") == ["Hewlett-Packard", "IBM", "Sun Microsystems"]
    assert split_vendor("VMware, Inc.") == ["VMware, Inc."]
    assert split_vendor("Example Co., Ltd.") == ["Example Co., Ltd."]
    assert split_vendor("Johnson & Johnson") == ["Johnson & Johnson"]
    assert split_vendor("Oracle / PeopleSoft") == ["Oracle / PeopleSoft"]


def test_stats_merge_case_variants_and_count_each_listed_vendor():
    records = [published(1, "WECON"), published(2, "Wecon"), published(3, "Wecon"), published(4, "IBM, EMC")]
    upcoming = [UpcomingAdvisory(zdi_can="ZDI-CAN-1", vendor="ibm")]
    records.append(published(5, "IBM"))

    stats = build_stats(records, upcoming)

    assert stats.by_vendor == {"IBM": 3, "Wecon": 3, "EMC": 1}


def test_different_company_names_are_not_merged():
    stats = build_stats([published(1, "HP"), published(2, "Hewlett-Packard"), published(3, "Hewlett Packard Enterprise")], [])
    assert len(stats.by_vendor) == 3


def test_written_records_use_one_spelling_per_vendor(tmp_path):
    records = [published(1, "Omron"), published(2, "Omron"), published(3, "OMRON"), published(4, "OMRON, EMC"), published(5, "Omron")]
    write_public_data(tmp_path, records, [], {})

    written = json.loads((tmp_path / "published.json").read_text(encoding="utf-8"))
    index = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    expected = ["Omron", "Omron", "Omron", "Omron, EMC", "Omron"]
    assert [r["vendor"] for r in written] == expected
    assert [r["vendor"] for r in index] == expected
