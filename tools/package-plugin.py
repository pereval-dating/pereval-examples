#!/usr/bin/env python3
"""Build the portable Pereval Integration plugin ZIP."""

import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Path to the plugin ZIP")
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[1]
    skill = Path("skills/pereval-integration")
    files = [
        Path("plugin.json"), Path("mcp.json"), Path("assets/logo.svg"), Path("LICENSE"),
        skill / "SKILL.md", skill / "version.json", skill / "scripts/check-contract.py",
    ]
    manifests = [json.loads((root / file).read_text(encoding="utf-8")) for file in (
        "plugin.json", ".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", skill / "version.json",
    )]
    if len({manifest["version"] for manifest in manifests}) != 1:
        parser.error("Plugin and skill versions must agree")
    for file, extra in (
        ("mcp.json", {"type": "streamable-http"}),
        (".claude-plugin/plugin.json", {"type": "http"}),
        (".cursor-plugin/plugin.json", {}),
    ):
        servers = json.loads((root / file).read_text(encoding="utf-8"))["mcpServers"]
        if servers != {
            "pereval-demo": {**extra, "url": "https://api.pereval.dating/mcp/demo"},
            "pereval-docs": {**extra, "url": "https://pereval.dating/mcp/docs"},
        }:
            parser.error(f"{file} must enable only the two keyless read-only servers")
    if missing := [str(path) for path in files if not (root / path).is_file()]:
        parser.error("Missing package files: " + ", ".join(missing))
    with ZipFile(args.output, "w", ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(root / path, path.as_posix())
    print(args.output)


if __name__ == "__main__":
    main()
