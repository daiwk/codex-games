# 风暴越境 · Storm Run

从雪岭天路出发，穿越红岩沙漠、龙卷风和雷雨峡谷。从十款 Storm 跑车中任选一辆，与九名对手同场竞速，你可以逐关挑战，也可以一次跑完全程。

![雷雨峡谷的雷击预警](screenshots/lightning.jpg)

[星云光环试射](screenshots/selection.jpg) · [蛇形螺旋试射](screenshots/viper.jpg) · [十车竞速](screenshots/pack.jpg) · [突发落石](screenshots/rockfall.jpg) · [雪岭天路](screenshots/mountains.jpg) · [赤岩荒漠](screenshots/desert.jpg) · [风暴走廊](screenshots/tornado.jpg) · [雷雨峡谷](screenshots/thunder.jpg)

新增路段实机画面 · [雪岭后段](screenshots/pass.jpg) · [沙漠谷地](screenshots/valley.jpg) · [风暴草原](screenshots/prairie.jpg) · [雨中峡谷](screenshots/gorge.jpg)

## 启动

从仓库根目录双击 `play-storm.command`（macOS）或 `play-storm.bat`（Windows）。终端也可以运行以下命令。

```sh
python3 play.py --game storm
```

需要 Python 3.9+ 以及支持 WebGL 2、开启硬件加速的浏览器。游戏资源和 Three.js 已保存在本地，游玩时无需联网或安装 Blender。使用 HTTP 启动，直接打开 HTML 会触发浏览器的本地模块限制。关闭终端或按 Ctrl+C 停止服务。

## 耐久、天气与漂移

[漂移](screenshots/drift.jpg) · [翻车退赛](screenshots/rollover.jpg)

- 十辆车各有 100 HP。左下角显示自己的耐久和损伤来源，附近对手的血条跟随车身。瞄准目标会显示橙色标记与距离。警车另计，不参与排名。
- 子弹、冲撞、撞护栏、钉带和天气险情会损坏车辆。车漆和钣金会逐渐破损，重伤会冒烟。低于 40 HP 后，转向响应、轮胎抓地力和发动机动力随伤势降低。驶过蓝色加速板能修复 8 HP，全程赛每次进入下一赛段能修复 50 HP，最多恢复至 100 HP。
- 每次发车和重试都会重新随机安排突发险情。雪岭多落石，荒漠混合落石与风暴，风暴走廊的旋风更常见，雷雨峡谷多雷击。落点一旦出现就会锁定，所有赛车共享同一片危险区。普通难度下落石、风暴和雷击分别扣 9、11、14 HP。风暴还会拉动方向。
- 看到倒计时，按箭头提示变道，或刹车让危险消散。简单、普通、困难的预警分别约为 1.3–1.5 秒、1.1–1.3 秒、0.9–1.1 秒。危险只持续一小段时间，同一次事件对每辆车最多造成一次伤害。
- 车速超过 54 km/h 时，转向并按住 **空格** 或触屏「漂移」，可以反打方向控制甩尾。持续滑行 12 米且未碰撞，松开手刹可获得出弯加速、氮气与漂移分。2.8 秒内再次漂移能连段，最高三倍。追缉赛还会给爆发氮气充能。
- 耐久归零即翻车退赛，无法取得本局星星或记录。对手报废后退出排名。前三名冲线会播放慢镜头和彩纸庆祝。按 **Enter** 或点「跳过」进入结算，**R** 重新发车。十车版单独记录最佳时间和奖牌，保留此前解锁的底盘灯与星星。

## 赛事与追缉

按 **T** 或点击顶部的赛事按钮，在默认的「追缉赛」和原版「对抗赛」之间切换。选项会保存在本机。两种赛事都保留十车竞速、武器、路板和三档难度。各自记录最佳时间和奖牌。

[测速龙门](screenshots/radar.jpg) · [回望追兵](screenshots/patrol.jpg) · [沙漠冲刺](screenshots/rush.jpg) · [钉带路障](screenshots/barricade.jpg) · [爆发氮气](screenshots/burst.jpg) · [解锁奖励](screenshots/rewards.jpg) · [冰蓝底盘灯](screenshots/garage.jpg)

追缉赛增加以下挑战。

- **警车与后视镜**　经过首座测速门后，警车会从后方追赶。左上角显示追缉等级及最近的警车距离，顶部有实时后视镜。按住 **B** 或长按后视镜可以回望，松开返回。速度越高，追缉等级上升越快，二级起会派出第二辆车。贴近车尾的警车会压制动力，及时加速拉开距离。领先全部警车至少 85 米即可甩脱，回复 35% 氮气并获得 9 秒喘息时间。
- **截停**　警车在身后 22 米内且车速低于 45 km/h 时开始倒数，持续四秒判定被截停。及时加速可清空倒数。被截停无法取得本场星星、记录或奖牌。
- **测速门**　每关三处，目标速度随难度和位置变化。通过时的时速达到牌面数值得一星，高出 20 或 40 km/h 可得两星或三星。每关最多九星，全程赛最多 36 星。
- **路障**　每关三处，拦截一侧车道。依照箭头提前变道，避开钉带可积攒爆发能量。压中会损失 8 HP，降速 38%，并中断助推。电脑车也会躲避。
- **爆发氮气**　跟在前车尾流中、过弯漂移、贴身超车、测速达标、通过路障或甩脱警车都能蓄能。右下角能量满后按 **K** 或点按「爆发」，可获得 2.2 秒强力助推，极速约 331 km/h。常规氮气仍用 **Shift**。
- **底盘灯**　每次跑完追缉赛时结算测速星星。累计 3、12、24 星分别解锁冰蓝、琥珀、紫电三款底盘灯。首次解锁会自动点亮，在选车界面按 **N** 或点击星星可切换或关闭。只影响外观。

## 选关

在主菜单按数字键或点击左下方图标。每关都有独立发车位和终点，所有关卡均可直接选择。

| 按键 | 关卡 | 里程 | 驾驶提示 |
| --- | --- | --- | --- |
| **1** | 雪岭天路 | 5.40 公里 | 中段连续上坡弯，出弯时用氮气超车 |
| **2** | 赤岩荒漠 | 5.40 公里 | 沿砂岩断崖行驶，提早向弯内修正方向 |
| **3** | 风暴走廊 | 5.40 公里 | 沿途有五处龙卷风，遇到强侧风时向箭头反方向修正 |
| **4** | 雷雨峡谷 | 5.40 公里 | 中段雨势减弱，最后两公里雨势再度加强，提前刹车 |
| **5** | 全程挑战 | 21.60 公里 | 连跑四个赛段，氮气和排名贯穿全程 |

前三名通关，依次获得金、银、铜牌。通过前三关的任意一关，可在结算页直接进入下一关。每种赛事的每个难度各自保留关卡最高奖牌和各车型最佳用时。在相同浏览器和端口打开可继续查看。旧版计时与奖牌不会被删除，本版对抗赛单独记录。

## 两种赛事的对抗规则

[射击实机画面](screenshots/shot.jpg) · [加速板和减速带](screenshots/pads.jpg) · [触发加速奖励](screenshots/turbo.jpg) · [雨中争夺加速板](screenshots/wet-road.jpg)

在选车界面点击顶部的难度，或按 **Q** 切换。首次默认普通，之后记住上次的选择。十辆车都能使用加速板、躲避减速带和射击，电脑车也会互相攻击。

- **简单** 适合熟悉路线。对手速度较慢，射击间隔较长。
- **普通** 需要兼顾过弯和抢加速板，留意后方来袭提示。
- **困难** 对手会更早变道抢加速板，射击更频繁、瞄准更准。

每个单关有 14 块蓝色加速板和 14 条黄黑减速带。部分并排布置，至少保留一条可避开的车道。十辆车可以分别触发同一块路板。

| 操作 | 效果 |
| --- | --- |
| 碾过蓝色箭头 | 立即提速，持续助推 1.8 秒，补充 25% 氮气并修复 8 HP |
| 压到黄黑减速带 | 降速 24%，取消路板助推，半秒内不能使用氮气 |
| **J** 或点击开火按钮 | 自动瞄准前方射界内的近车，最远锁定距离 95 米。没有目标时直射，变道可躲避子弹 |
| 按住 **J** 或开火按钮 | 连射，每轮 5 发，打空后 2.4 秒自动装填 |
| 中弹 | 简单、普通、困难分别扣 2、3、4 HP，速度降低 16%，获得 2.35 秒保护，仍可继续比赛 |

结算时可查看命中、受击、维修、避险和漂移数据。

## 驾驶

- **V** 切到下一辆，**Shift + V** 切到上一辆，也可点色块直接选车。选车时按 **J** 或点「试射」可慢放预览专属弹道，进入比赛时弹药全满。**Enter** 进入发车位。按住 **W / ↑** 给油时全员起跑。也可以直接在选车时按住油门出发。
- **A / D** 或 **← / →** 调整方向，**S / ↓** 刹车，**空格** 手刹漂移，**Shift** 消耗氮气加速。氮气会逐渐恢复，漂移能加快恢复。
- **C** 切换近跟车、远跟车和车头镜头，**H** 隐藏或显示仪表，**F** 全屏，**M** 静音。**Esc / P** 暂停，**R** 重开。触屏可用画面按钮。
- 弯道有方向辅助。碰到护栏或其他车会损失速度。

## 车辆

| 车型 | 外观 | 开火特效 | 可编辑 Blender 工程 |
| --- | --- | --- | --- |
| [Storm GT](models/StormGT.jpg) | 橙红车漆、黑色尾翼 | 烈焰曳光 | [StormGT.blend](models/StormGT.blend) |
| [Storm R](models/StormR.jpg) | 电光蓝、双条纹、宽体高尾翼 | 双轨脉冲 | [StormR.blend](models/StormR.blend) |
| [Storm RS](models/StormRS.jpg) | 珍珠白、黑红拉花、鸭尾 | 银翼飞刃 | [StormRS.blend](models/StormRS.blend) |
| [Storm X](models/StormX.jpg) | 柠檬黄、车顶进气、分体尾翼 | 金色电弧 | [StormX.blend](models/StormX.blend) |
| [Storm Viper](models/StormViper.jpg) | 翡翠绿、双驼峰敞篷 | 蛇形螺旋 | [StormViper.blend](models/StormViper.blend) |
| [Storm Ember](models/StormEmber.jpg) | 绯红复古双门、三联竖尾灯 | 熔岩彗星 | [StormEmber.blend](models/StormEmber.blend) |
| [Storm Nova](models/StormNova.jpg) | 紫色耐力赛车、背鳍和拱形尾翼 | 星云光环 | [StormNova.blend](models/StormNova.blend) |
| [Storm Tide](models/StormTide.jpg) | 青蓝拉力掀背、车顶扰流板 | 潮汐波 | [StormTide.blend](models/StormTide.blend) |
| [Storm Onyx](models/StormOnyx.jpg) | 石墨灰、荧光绿双层尾翼 | 碎晶弹 | [StormOnyx.blend](models/StormOnyx.blend) |
| [Storm Rose](models/StormRose.jpg) | 玫红敞篷、白色防滚架和圆尾灯 | 玫瑰星芒 | [StormRose.blend](models/StormRose.blend) |

点击车型名可预览棚拍渲染图。十款车都能直接选择，浏览器会记住上次选中的车。其余九款由电脑驾驶，各有行车线、入弯速度和加速策略。每款车有独立的枪口闪光、弹道、命中特效和射击音效。所有车型共用一套 GT 底盘和驾驶参数，射速与伤害一致。

模型以米为单位，游戏版 GLB 使用 Y 轴向上、车头朝 -Z。四个车轮保留独立轮轴。Blender 5 工程包含车体、摄影机、灯光和材质，可按 F12 渲染。修改 Blender 工程后需另行导出才能更新游戏里的模型。

## 资源与开发

- 赛道、车辆和程序音效均为本作制作。远山和天空使用全景图，植被结合三维草叶与带风摆的贴片。近景地形、岩体、公路、车辆和天气由 WebGL 实时绘制。龙卷风通过着色器采样旋转的密度场，积水反射通过第二台镜头绘制。
- [Three.js](https://threejs.org/) 0.185.1 及加载器保存在 vendor，附有 [MIT 许可](vendor/three-LICENSE.txt)。
- 路面与岩土纹理来自 Poly Haven 的 [Asphalt 02](https://polyhaven.com/a/asphalt_02)、[Rocky Terrain](https://polyhaven.com/a/rocky_terrain)、[Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02)、[Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) 和 [Terrain Red 01](https://polyhaven.com/a/terrain_red_01)。另用了[四组岩石扫描模型](tools/rocks-sources.md)。以上资源均按 [CC0](https://polyhaven.com/license) 使用。
- 内置 imagegen 生成了[远景贴图](tools/landscapes.md)、[植被图集](tools/vegetation-prompt.md)和[砂岩表面](tools/mesas.md)，链接内有提示词与实际文件名。
- 车型生成脚本在 tools 中。运行 `python3 tools/build_fleet.py` 可从 GT 原车生成六款新 GLB，Blender 工程的生成命令见该脚本开头。修改游戏或素材后，运行 `python3 sites/storm-run/tools/manifest.py` 刷新清单，用 `python3 play.py --game storm --check` 校验。运行 `python3 sites/storm-run/tools/build-site.py` 可把游戏和 Three.js 许可复制到本目录的 `dist/`，用于独立网页部署。
- 调试时可用网址参数 `?event=chase&stage=3&car=rs&difficulty=hard` 预选关卡、车型和难度。event 可选 chase 或 battle，stage 可选 1 至 5，car 可选 gt、r、rs、x、viper、ember、nova、tide、onyx、rose，difficulty 可选 easy、normal、hard。浏览器导出 `render_game_to_text()` 与 `advanceTime(ms)` 便于回归测试。在游戏目录运行 `node tools/test-race.mjs` 可模拟 60 场对抗赛，运行 `node tools/test-pursuit.mjs` 可验证 30 场追缉赛、暂停、截停和重开。运行 `node tools/test-fleet.mjs` 检查十款车和射击特效，`node tools/test-storm.mjs` 检查随机事件及伤害窗口，`node tools/test-drift.mjs` 验证漂移和结算逻辑。
