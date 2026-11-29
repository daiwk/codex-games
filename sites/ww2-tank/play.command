#!/bin/sh
set -eu

site_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
project_dir="$site_dir/godot"
asset_tool="$site_dir/../../tools/materialize_assets.py"
if [ ! -f "$asset_tool" ]; then
    asset_tool="$site_dir/tools/materialize_assets.py"
fi
engine="${WW2_TANK_GODOT:-}"
if [ -z "$engine" ]; then
    for candidate in godot4 godot /Applications/Godot.app/Contents/MacOS/Godot "$HOME/Downloads/Godot.app/Contents/MacOS/Godot"; do
        if command -v "$candidate" >/dev/null 2>&1; then
            engine="$candidate"
            break
        fi
    done
fi

if [ -z "$engine" ]; then
    printf '%s\n' '未找到 Godot 4。安装到「应用程序」，或用 Godot 导入本目录下的 godot/project.godot。' >&2
    exit 1
fi

python3 "$asset_tool" ww2-tank --destination "$project_dir"
"$engine" --headless --path "$project_dir" --import --quiet
exec "$engine" --path "$project_dir" "$@"
