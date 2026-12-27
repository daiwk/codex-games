# 星轨突袭 · Orbit Strike

驾驶战机在行星轨道上迎击敌军。战机自动向前飞行，你负责横移、升降、瞄准和闪避。三关可分别挑战，通过前两关后也可直接飞往下一战区。

![九架战机与日冕的机体参数](screenshots/hangar.jpg)

[链式电弧](screenshots/combat.jpg) · [蜂群齐射](screenshots/swarm.jpg) · [聚能光束](screenshots/beam.jpg) · [火星碎石带](screenshots/mars.jpg) · [星环防卫区](screenshots/rings.jpg) · [指挥舰](screenshots/boss.jpg)

## 启动

macOS 双击根目录的 `play-orbit.command`，Windows 双击 `play-orbit.bat`。也可进入仓库根目录运行下面的命令。

```sh
python3 play.py --game orbit
```

本地启动需要 Python 3.9+，浏览器需支持 WebGL 2，建议开启硬件加速。网页、模型、音效和贴图都在本地，无需额外安装依赖。浏览器加载 ES 模块需要 HTTP 服务，直接双击 HTML 无法运行。终端按 Ctrl+C 停止服务。

## 第一次出击

- 按 **G** 打开战机库，点击机型或按 **1–9** 选机。首次进入默认驾驶「日冕」，下次会沿用你选择的战机。按 **Enter** 直接起飞。
- 按住 **J** 连射，用 **WASD** 把准星移近敌机。青色框表示主炮已锁定。「日冕」的链式电弧可以从目标跳向附近的敌机。
- 按 **K** 发射追踪导弹，按住可连续发射。导弹锁定范围比主炮大。弹药最多三枚，消耗后逐枚恢复。
- 有敌机时按 **L** 释放特殊武器，冷却 9 秒。想集中火力打指挥舰就选聚能光束，想分头追击多架敌机就选蜂群齐射，敌人聚集时可以用雷霆风暴连续放电。特殊武器不消耗追踪导弹。
- 敌机蓄光后会向你所在的位置开火，及时横移。按住 **Shift** 加力可提高航速和横移速度，并减少 40% 伤害。耗尽后要等能量回到 25% 才能再用。
- 看到橙色「闪避」提示，横移或按 **空格** 翻滚。翻滚期间有 0.55 秒保护，冷却 2.6 秒。脱离伤害 3.8 秒后，护盾开始恢复。每波间隙对准绿色补给飞过，可修复机体、恢复护盾并补充一枚导弹。
- 消灭全部四波敌舰，包括最后一波的指挥舰和护航机。指挥舰受损后会增加弹幕密度。结算页显示击毁数、得分和用时。每个关卡、难度及战机组合的最快通关时间分别保存在当前浏览器，换端口后纪录不互通。

## 操作

| 场景 | 按键 | 操作 |
| --- | --- | --- |
| 任务页 | 1 / 2 / 3 | 近地拦截 / 赤星突围 / 星环要塞 |
| 任务页和战机库 | G | 切换任务页与战机库 |
| 战机库 | 1–9 | 按九宫格顺序选机 |
| 任务页和战机库 | V 或 ← / → | 更换战机，可拖动旋转模型 |
| 任务页和战机库 | Q | 轮换简单、普通、困难 |
| 任务页、战机库、结算 | Enter | 开始或执行主按钮 |
| 作战 | WASD 或方向键 | 左右移动、升降 |
| 作战 | J / 鼠标左键 | 发射主炮 |
| 作战 | K / 鼠标右键 | 追踪导弹 |
| 作战 | L 或点击特殊武器按钮 | 释放特殊武器 |
| 作战 | Shift / 空格 | 加力 / 翻滚 |
| 作战 | C / H | 切换追尾、远景、机首镜头 / 显隐仪表 |
| 作战 | Esc 或 P / R | 暂停、继续 / 重新出击 |
| 全局 | F / M | 全屏 / 静音 |

触屏设备可横屏使用左侧摇杆和右侧作战按钮，支持移动时同时开火。手机浏览器的全屏能力取决于系统支持。

## 战机库

| 编号 | 战机 | 主炮 | 特殊武器 | 机体 / 护盾 | 巡航速度 | 导弹补充 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | XF-07 游隼 | 双联脉冲 | 聚能光束 | 100 / 70 | 57 m/s | 4.6 秒 |
| 2 | VX-12 夜枭 | 速射机炮 | 蜂群齐射 | 85 / 55 | 64 m/s | 4.1 秒 |
| 3 | AX-29 赤鲨 | 霰弹炮 | 雷霆风暴 | 135 / 95 | 51 m/s | 5.0 秒 |
| 4 | LR-34 长矛 | 电磁轨炮 | 雷霆风暴 | 90 / 65 | 55 m/s | 4.8 秒 |
| 5 | EN-48 飞鳐 | 链式电弧 | 聚能光束 | 90 / 90 | 59 m/s | 4.5 秒 |
| 6 | NS-55 幽影 | 等离子炮 | 蜂群齐射 | 95 / 75 | 61 m/s | 4.2 秒 |
| 7 | HB-61 山岳 | 霰弹炮 | 蜂群齐射 | 155 / 105 | 48 m/s | 5.4 秒 |
| 8 | OR-76 日冕 | 链式电弧 | 雷霆风暴 | 110 / 100 | 54 m/s | 4.7 秒 |
| 9 | RX-90 血刃 | 速射机炮 | 聚能光束 | 115 / 55 | 62 m/s | 4.4 秒 |

![夜枭以蜂群齐射围攻敌人](screenshots/swarm.jpg)

## 开发与资源

- `main.js` 管理输入、菜单和存档，`sim.js` 按每秒 60 步模拟战斗。`arsenal.js` 定义战机性能和装备，战机和舰队由 `fighter.js` 和 `fleet.js` 生成。`space.js` 负责摄像机、灯光和轨道环境，`ordnance.js` 绘制武器轨迹，`blasts.js` 处理爆炸，`effects.js` 管理战斗特效与护盾，`hud.js` 负责战斗仪表。引擎与战斗音效由 `audio.js` 实时合成。
- 本地 [Three.js](https://threejs.org/) 及加载器沿用《风暴越境》所带版本，附 [MIT 许可](vendor/three-LICENSE.txt)。小行星使用同一游戏的岩石资源，取自 Rico Cilliers 制作的 [Poly Haven Boulder 01](https://polyhaven.com/a/boulder_01)，使用 [CC0](https://polyhaven.com/license) 许可。行星远景由内置 image_gen 生成，见[三张贴图与提示词](tools/plates.md)。
- 浏览器查询参数支持 `?stage=2&craft=1&difficulty=hard`。关卡可填 1 至 3，战机可填 1 至 9，难度为 easy、normal、hard。使用 `?manual=1` 暂停自动计时，再调用 `window.advanceTime(ms)` 推进和 `window.render_game_to_text()` 读取状态。
- 在仓库根目录运行 `node sites/orbit-strike/tools/test-sim.mjs`（Node 22+）测试九架战机在三关和三档难度下的 81 种通关组合，以及战败、重放和武器逻辑。修改运行文件后用 `python3 sites/orbit-strike/tools/manifest.py` 更新清单，再用 `python3 play.py --game orbit --check` 校验。
- 运行 `python3 sites/orbit-strike/tools/build-site.py` 会校验并复制清单内的运行文件到 `sites/orbit-strike/dist/`，可由静态服务器直接托管。
- 美术参考了 [ILM 对《星球大战外传：侠盗一号》太空战的制作访谈](https://www.ilm.com/rogue-one-scarif-star-wars-interview-knoll-leo-falls-ellis/)和 [Wētā Digital 对《复仇者联盟》的视效访谈](https://www.artofvfx.com/the-avengers-guy-williams-superviseur-vfx-weta-digital/)。战机、舰队和武器效果均为本游戏原创。
