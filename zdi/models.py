"""Typed records for ZDI advisory data."""

import re

from pydantic import BaseModel, Field, model_validator

CVE_ID = re.compile(r"CVE-\d{4}-\d{4,}", re.IGNORECASE)


def cve_ids(*values: str | None) -> list[str]:
    """Return every distinct CVE ID found in the given strings, in order."""
    return list(dict.fromkeys(match.upper() for value in values if value for match in CVE_ID.findall(value)))


class PublishedAdvisory(BaseModel):
    kind: str = "published"
    zdi_id: str
    zdi_can: str | None = None
    vendor: str | None = None
    vendor_url: str | None = None
    cve: str | None = None
    cves: list[str] = Field(default_factory=list)
    cvss: float | None = None
    cvss_vector: str | None = None
    published_date: str | None = None
    updated_date: str | None = None
    title: str
    url: str

    @model_validator(mode="after")
    def list_cves(self):
        self.cves = cve_ids(*self.cves, self.cve)
        return self


class UpcomingAdvisory(BaseModel):
    kind: str = "upcoming"
    zdi_can: str
    vendor: str | None = None
    vendor_url: str | None = None
    cvss: float | None = None
    cvss_vector: str | None = None
    reported_date: str | None = None
    deadline: str | None = None
    discoverer: str | None = None
    status: str = "upcoming"


class AdvisoryDetail(BaseModel):
    kind: str = "published"
    zdi_id: str
    zdi_can: str | None = None
    title: str
    advisory_date: str | None = None
    updated_date: str | None = None
    cve: str | None = None
    cves: list[str] = Field(default_factory=list)
    cve_url: str | None = None
    cvss: float | None = None
    cvss_vector: str | None = None
    affected_vendors: list[str] = Field(default_factory=list)
    affected_products: list[str] = Field(default_factory=list)
    vulnerability_details: str | None = None
    additional_details: str | None = None
    disclosure_timeline: list[str] = Field(default_factory=list)
    credit: str | None = None
    source_url: str
    search_text: str = ""

    @model_validator(mode="after")
    def list_cves(self):
        self.add_cves([])
        return self

    def add_cves(self, more: list[str]) -> None:
        """Record every CVE in `cves`; `cve` stays a single ID, the first one."""
        self.cves = cve_ids(*self.cves, self.cve, *more)
        if self.cves:
            self.cve = self.cves[0]


class Stats(BaseModel):
    total_published: int = 0
    total_upcoming: int = 0
    high_cvss: int = 0
    cve_coverage: int = 0
    by_year: dict[str, int] = Field(default_factory=dict)
    by_vendor: dict[str, int] = Field(default_factory=dict)
    by_cvss_band: dict[str, int] = Field(default_factory=dict)
    upcoming_deadline_state: dict[str, int] = Field(default_factory=dict)
