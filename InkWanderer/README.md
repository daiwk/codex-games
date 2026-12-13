# 墨行记 · InkWanderer

白衣侠客沈汀踏水过两仪渡口。单数阵迎战三名伏客，双数阵独战「墨魇·渡厄」。击败敌人后，选一式心法进入下一阵。按 **T** 可从开场直接挑战首领，按 **V** 可随时召马或下马。

[首领战实机分镜](media/duel-sequence.jpg) · [首阵实机分镜](media/sequence.jpg) · [竹海](media/bamboo.jpg) · [验收记录](CHECKS.md)

![策马破阵](media/duel.jpg)

## 开始游戏

用 Godot 4.7.2 打开本目录的 `project.godot`，按 F5。模型、纹理、动画、字体和声音均在本目录内。已导出的 macOS 版可直接打开 `build/InkWanderer.app`。Web 版可双击 `play-web.command`，由 Python 3 启动本地 HTTP 服务。浏览器需要 WebGL 2，第一次交互激活声音。

| 操作 | 键盘与鼠标 | 触屏 |
| --- | --- | --- |
| 移动 | WASD 或方向键 | 左侧拖动 |
| 三段连斩 | 点按或按住 J 或鼠标左键 | 点按或长按「斩」 |
| 掠步 | 空格、K 或鼠标右键 | 闪 |
| 破浪 | Q 弓步突进，骑乘时变为奔雷冲锋 | 突 |
| 回风 | E 或 L 旋身扫阵 | 风 |
| 飞瀑 | F 腾空落斩，骑乘时在鞍上出招 | 落 |
| 上下马 | V | 骑、步 |
| 首阵与首领切换 | 开场或暂停时按 T | 开场点上方文字 |
| 暂停 | P 或 Esc | 歇 |
| 战后选择 | 1 / 2 / 3 或点选心法 | 点选心法 |
| 其他 | B 切换渡口与竹海，H 隐藏界面，M 静音，R 重开 | 落败后触摸重开 |

移动或出招即开战。近身自动转向目标。连击积墨，受击或停手退墨。朱印显示「清、淡、重、浓、焦」，每升一档伤害提高 7%。三式心法从六式中随机抽取，效果可叠加，每次过阵回复 18 点气血。

**渡厄** 会在招式起手时锁定朱红预警。「断流」沿直线冲阵，「横江」环身横扫，「墨劫」腾空后震开大范围墨浪。离开预警区或把掠步留到判定时刻。抓住「破绽」可多造成 25% 伤害。半血后蓄势变短。

## 构建和演示

可通过环境变量 GODOT、FFMPEG 指定可执行文件。使用匹配的 macOS Universal 导出模板和无线程 Web 发布模板。Web 模板可用 GODOT_WEB_TEMPLATE 指向 web_nothreads_release.zip。构建器也支持仓库缓存或引擎安装的模板。

```sh
python3 tools/build.py
python3 tools/site.py
python3 tools/serve.py
python3 tools/record.py
python3 tools/record.py --boss
```

构建结果在本地 build 目录。site.py 生成可独立托管的 InkWanderer-Web.zip，并在 ink-site/dist 生成适合文件大小受限的静态站点，用浏览器的 DecompressionStream 还原游戏数据。录制需要图形设备和带 libx264、AAC 的 FFmpeg。脚本临时写入 override.cfg，驱动 Godot Movie Maker 输出 900 帧及混音。首阵和首领战分别输出到 media/InkWanderer.mp4 和 media/Duel.mp4。可用 `-- --demo --boss --audit` 在 Godot 中重放相同指令。视频与编译结果保留在本地，仓库提供分镜、源码和生成工具。

### 竖屏素材

tools/film_take.gd 使用单独的竖屏摄影机，仅供录制。lake 与 boss 通过正式战斗逻辑重放输入，保留界面。opening 和 grove 为特写，layers、ride、end 用于讲解场景分层与展示坐骑。tools/making_of.gd 用当前骨骼解算结果生成慢动作演示。可使用以下命令录制原始素材，调试视窗不参与游戏发布。

```sh
godot --resolution 1080x1920 --disable-vsync --fixed-fps 60 --write-movie build/boss.avi --quit-after 1020 -s tools/film_take.gd -- --take=boss --demo --boss
godot --resolution 1080x1350 --disable-vsync --fixed-fps 60 --write-movie build/rig.avi --quit-after 480 -s tools/making_of.gd
```

## 小红书小工具

[小工具容器规范](https://miniapp-sandbox.xiaohongshu.com/minitool/doc) 禁止 WebAssembly。minitool 是独立的离线 Canvas 2D 适配版。四张图集从同一组骨骼与坐骑动画渲染，共 256 帧。按每帧投影坐标绘制拖尾，复用渡口场景、首领、马战、技能和心法。采用侧向角色帧、碰撞范围判定和合成提示音，省去实时三维光影和长配乐。支持横竖屏与多点触控。在具备相应客户端能力时使用安全区、短振动和战斗常亮。无网络依赖。

小工具的椭圆场地宽 48 米，纵深 40 米。左侧拖动摇杆，点地面也能前往，点敌人会接近并优先瞄准。骑乘时可借助罗盘和屏外箭头找回目标。攻击起手可以闪避，收招时可接下一招。开场或点「歇」后能切换竹海和渡口，键盘用 **B**。换景会保留当局进度。

```sh
# 可选，更新角色或场景后重绘，需要 Godot 图形窗口
godot --disable-vsync -s tools/atlas.gd
godot --disable-vsync -s tools/lake_export.gd
# 从已有图集复测及打包
node tools/test_minitool.cjs
python3 tools/pack_minitool.py
```

打包器使用安装在仓库 .codex/skills 下的 [minitool-zip-builder 1.11.1](https://fe-static.xhscdn.com/minitool/20261117152455/minitool-zip-builder-1.11.1.skill)，输出 build/InkWanderer-MiniTool.zip。提交前需在创服平台模拟器、Android 和 iOS 真机分别验证同一份 ZIP。

## 代码与素材

- main.gd 负责关卡、输入、镜头与心法。fighter.gd、duel.gd 负责战斗时间轴、攻击与判定，boss_look.gd 生成面具、披风和预警。
- costume.gd、footwork.gd、steed.gd 驱动双手挂点、步法、衣饰、马匹步态和鞍座。ribbon.gd 逐物理帧从骨骼挂点生成墨迹。
- 渡口采用四层原创程序笔触山水画、镜面投影、流动墨纹、踏水波纹和飞沫。竹海采用程序几何体与动态竹影。共用宣纸后处理和五档墨色。
- tools/rig.py 从 shared-assets 提取 bandit 底模和同骨架动作，不使用其他游戏的主角网格。马匹和鞍具使用本仓库授权复用的资源。素材重制脚本另需 NumPy、SciPy、Pillow、fontTools 等。许可见 [assets/licenses](assets/licenses/Credits.txt)。
