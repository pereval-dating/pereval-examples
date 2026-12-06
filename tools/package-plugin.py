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
    portable = json.loads((root / "mcp.json").read_text())["mcpServers"]["pereval-demo"]["url"]
    claude = json.loads((root / ".claude-plugin/plugin.json").read_text())["mcpServers"]["pereval-demo"]["url"]
    if portable != claude:
        parser.error("The portable and Claude manifests must reference the same demo endpoint")
    if missing := [str(path) for path in files if not (root / path).is_file()]:
        parser.error("Missing package files: " + ", ".join(missing))
    with ZipFile(args.output, "w", ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(root / path, path.as_posix())
    print(args.output)


if __name__ == "__main__":
    main()
