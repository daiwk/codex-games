"""Build an offline distribution containing only Storm Run and its source assets."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

site = Path(__file__).resolve().parents[1]
root = site.parents[1]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'StormRun.zip'
runtime = json.loads((site/'manifest.json').read_text(encoding='utf-8'))

def put(archive, path, contents, executable=False):
    entry = ZipInfo('StormRun/' + path)
    entry.create_system = 3
    entry.external_attr = (0o100755 if executable else 0o100644) << 16
    archive.writestr(entry, contents, compress_type=ZIP_DEFLATED)

with ZipFile(out, 'w', ZIP_DEFLATED) as archive:
    for path in ['play.py', 'play-storm.command', 'play-storm.bat', 'play.command', 'play.bat']:
        data = (root / path).read_bytes()
        if path == 'play.py':
            data = data.replace(b'default="duel"', b'default="storm"')
        put(archive, path, data, path.endswith(('.command', '.py')))
    put(archive, 'README.txt', '''风暴越境 · STORM RUN

完整解压此目录。需要 Python 3.9+ 和支持 WebGL 2 的浏览器。
macOS 双击 play-storm.command，Windows 双击 play-storm.bat。
也可以在终端运行 python3 play.py --game storm

T 切换追缉赛和对抗赛。追缉赛中按提示避开钉带，跟车、漂移和贴身超车蓄能。
蓄满后按 K 爆发，拉开 85 米即可甩脱警车。警车紧跟时持续低速 4 秒会被截停。
通过测速门收集星星，按 N 切换解锁的底盘灯。
十款跑车任选，按 V 换车、Shift + V 选上一辆，按 J 试射专属弹道。
1–4 选择单关（5.4 公里），5 挑战全程（21.6 公里）。前三名通关，按名次获得金、银、铜牌。
按 Q 切换简单、普通和困难。按住 J 连射，每轮 5 发，自动装填。
十车同场，100 HP。撞车、中弹和天气险区会损伤车身，40 HP 以下操控变差，归零翻车退赛。
蓝色加速板加速、补氮气、维修 8 HP。注意随机雷击、落石、风暴和黄黑减速带。
倒计时出现时按提示变道，或减速等危险消散。每次重试都会刷新突发事件。
车速超过 54 km/h，转向并按空格漂移，滑行 12 米后松开可加速，连段最高三倍。
按住 W 发车，A / D 转向，S 刹车，Shift 加速，空格漂移。
C 切换镜头，H 隐藏仪表，F 全屏，Esc 暂停，R 重开。

十个 Blender 工程在 sites/storm-run/models/。详见 sites/storm-run/README.md。
''')
    files = [site / name for name in runtime]
    files += [site/'README.md', site/'vendor/three-LICENSE.txt', site/'manifest.json']
    for folder, patterns in [('tools', ('*.py','*.md','*.mjs')), ('models', ('*.blend','*.jpg')), ('screenshots', ('*.jpg',))]:
        for pattern in patterns:
            files.extend((site/folder).glob(pattern))
    for file in sorted(files):
        archive.write(file, 'StormRun/'+file.relative_to(root).as_posix())
with ZipFile(out) as archive:
    assert archive.testzip() is None
    print(out, len(archive.namelist()), 'files', out.stat().st_size, 'bytes')
