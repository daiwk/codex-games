#!/usr/bin/env python3
"""Copy the shared runtime assets into a local or staged Godot project."""

import argparse
import filecmp
from pathlib import Path
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SHARED = ROOT / "shared-assets"


def materialize_godot(project: str, destination: Path) -> None:
    source = SHARED / "runtime" / project
    if not source.is_dir():
        raise FileNotFoundError(f"Shared Godot assets were not found at {source}")
    if not (destination / "project.godot").is_file():
        raise FileNotFoundError(f"Godot project was not found at {destination}")

    for asset in sorted(source.rglob("*")):
        relative = asset.relative_to(source)
        if any(part.startswith(".") for part in relative.parts) or not asset.is_file():
            continue
        target = destination / relative
        if target.is_file() and filecmp.cmp(asset, target, shallow=False):
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(prefix=".asset-", dir=target.parent, delete=False) as stream:
            pending = Path(stream.name)
        try:
            shutil.copy2(asset, pending)
            pending.replace(target)
        finally:
            pending.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", choices=["ww2-tank", "wenfeng-web", "changban-rpg"])
    parser.add_argument("--destination", type=Path, help="Godot directory for an isolated/manual build")
    args = parser.parse_args()
    project = "wenfeng-web" if args.project == "changban-rpg" else args.project
    destination = ROOT / "sites" / project / "godot"
    if not destination.is_dir() and (ROOT / "godot" / "project.godot").is_file():
        destination = ROOT / "godot"
    materialize_godot(project, args.destination or destination)


if __name__ == "__main__":
    main()
