"""Clean up the vendor field of advisory list records."""

from collections import Counter

# A comma followed by one of these belongs to the company name ("VMware, Inc.").
LEGAL_SUFFIXES = {"ab", "ag", "bv", "co", "corp", "corporation", "gmbh", "inc", "limited", "llc", "lp", "ltd", "plc", "sa"}


def split_vendor(value: str) -> list[str]:
    """Split a vendor field that names several vendors, separated by commas."""
    names: list[str] = []
    for part in value.split(","):
        part = part.strip()
        if not part:
            continue
        if names and part.lower().replace(".", "") in LEGAL_SUFFIXES:
            names[-1] = f"{names[-1]}, {part}"
        else:
            names.append(part)
    return names


def preferred_spellings(values) -> dict[str, str]:
    """Map each lower-cased vendor name to its most common spelling.

    Ties go to the spelling that sorts first, so the result does not depend on record order.
    Only letter case is merged: different names stay different vendors.
    """
    counts = Counter(name for value in values if value for name in split_vendor(value))
    preferred: dict[str, str] = {}
    for name, _ in sorted(counts.items(), key=lambda item: (-item[1], item[0])):
        preferred.setdefault(name.lower(), name)
    return preferred


def vendor_names(value: str | None, preferred: dict[str, str]) -> list[str]:
    """Return the distinct vendors named in a field, in their preferred spelling."""
    if not value:
        return []
    return list(dict.fromkeys(preferred.get(name.lower(), name) for name in split_vendor(value)))


def normalise_vendor_case(records) -> None:
    """Rewrite each record's vendor field to the preferred spelling of each name in it."""
    preferred = preferred_spellings(record.vendor for record in records)
    for record in records:
        if record.vendor:
            record.vendor = ", ".join(vendor_names(record.vendor, preferred))
