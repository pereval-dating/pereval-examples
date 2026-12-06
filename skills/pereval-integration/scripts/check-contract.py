#!/usr/bin/env python3
"""Check the Pereval API contract or the installed integration skill version."""

import argparse
import difflib
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import urlparse
from urllib.request import urlopen

CONTRACT_URL = "https://pereval.dating/openapi.yaml"
SKILL_URL = (
    "https://raw.githubusercontent.com/pereval-dating/pereval-examples/"
    "main/skills/pereval-integration/version.json"
)
SKILL_RELEASE_LINK = "https://github.com/pereval-dating/pereval-examples/tree/main/skills/pereval-integration"
SKILL_MANIFEST = Path(__file__).resolve().parents[1] / "version.json"


def download_text(url, max_bytes):
    with urlopen(url, timeout=15) as response:
        if urlparse(response.url).scheme != "https":
            raise ValueError("download did not use HTTPS")
        data = response.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError("response exceeds the download limit")
    return data.decode("utf-8-sig")


def download_contract():
    contract = download_text(CONTRACT_URL, 2 * 1024 * 1024)
    if not contract.lstrip().startswith("openapi:") or "\npaths:" not in contract:
        raise ValueError("response does not look like the Pereval OpenAPI YAML")
    return contract


def skill_version(manifest):
    data = json.loads(manifest)
    version = data.get("version") if isinstance(data, dict) else None
    if not isinstance(version, str) or not re.fullmatch(r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}", version):
        raise ValueError("skill manifest must contain a MAJOR.MINOR.PATCH version")
    return tuple(map(int, version.split("."))), version


def check_skill():
    try:
        installed, installed_label = skill_version(SKILL_MANIFEST.read_text(encoding="utf-8"))
        published, published_label = skill_version(download_text(SKILL_URL, 4096))
    except (OSError, ValueError) as error:
        print(f"Could not check the Pereval skill version: {error}", file=sys.stderr)
        return 2

    if published > installed:
        print(f"Pereval skill update available: {installed_label} → {published_label}")
        print(f"Review published changes: {SKILL_RELEASE_LINK}")
        return 1
    if published < installed:
        print(f"Pereval skill {installed_label} is ahead of the published {published_label}")
    else:
        print(f"Pereval skill {installed_label} is up to date")
    return 0


def record_snapshot(path, contract):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as output:
        temp_path = Path(output.name)
        try:
            output.write(contract)
            output.close()
            temp_path.replace(path)
        finally:
            temp_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, nargs="?", help="Path to the last tested OpenAPI YAML")
    parser.add_argument("--check-skill", action="store_true", help="Compare the installed and published skill versions")
    parser.add_argument("--record", action="store_true", help="Save the current contract as the baseline")
    args = parser.parse_args()
    if args.check_skill:
        if args.snapshot or args.record:
            parser.error("--check-skill takes no snapshot or --record flag")
        return check_skill()
    if args.snapshot is None:
        parser.error("a snapshot path is required for the OpenAPI check")

    try:
        baseline = None if args.record else args.snapshot.read_text(encoding="utf-8-sig")
        current = download_contract()
        if args.record:
            record_snapshot(args.snapshot, current)
            print(f"Recorded Pereval OpenAPI in {args.snapshot}")
            return 0
    except (OSError, ValueError) as error:
        print(f"Could not check the Pereval contract: {error}", file=sys.stderr)
        return 2

    if baseline.splitlines() == current.splitlines():
        print("Pereval OpenAPI is unchanged")
        return 0

    for line in difflib.unified_diff(
        baseline.splitlines(), current.splitlines(),
        fromfile=str(args.snapshot), tofile=CONTRACT_URL, lineterm="",
    ):
        print(line)
    return 1


if __name__ == "__main__":
    sys.exit(main())
