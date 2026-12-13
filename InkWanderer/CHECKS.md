# 墨行记实机验收

环境为 Apple M2、Godot 4.7.2、Compatibility 和 Chrome WebGL 2。macOS Universal 应用通过本机签名检查，未做 Apple 公证。未验证 Windows、Linux 或实体移动设备。

## 操作与回放

- test_inputs.gd 通过 14 项，包括长按连斩、移动、闪避、回风、换景、暂停、隐藏界面、落败、重开、获胜与心法进入第二阵。
- test_duel.gd 通过 9 项，覆盖首领直达、破浪、飞瀑、上下马、大幅步法、马蹄落点及鞍座、三种锁定预警、半血变招与第三阵。弓步最大站距 1.226 米，腾空高度 1.130 米，骑乘骨盆到鞍座挂点最大偏差小于 0.001 米。
- test_touch.gd 通过 6 项。实测输入事件发现界面会截留点击，改为透传。复测触摸直达、双指移动与上马、松手与技能、暂停、继续、鼠标左键。
- 网站发布包本地 HTTP 测试通过，Chrome 能打开分块压缩资源、初始化 WebGL 2、进入首领战并操作坐骑。macOS 导出程序运行首领回放，14.517 秒击倒首领。

## 逐帧复查

两段无界面回放各 15.00 秒、1920×1080、60 fps、H.264 与 48 kHz 立体声 AAC。记录使用正式战斗队列与 AI。连帧检查包括上马、腾身、受击、收步、预警和攻击尾迹。镜头在两人前后重叠时向侧面让位，冲锋遇到岸边受阻时停止前推。

| 900 个物理帧 | [首阵](media/sequence.jpg) | [首领](media/duel-sequence.jpg) |
| --- | --- | --- |
| 命中 / 受击 | 20 / 2 | 17 / 2 |
| 墨色覆盖 | 五档 | 五档 |
| 主角刀刃外法线朝胸骨 | 0 帧 | 0 帧 |
| 相邻帧最大刀面夹角 | 34.9° | 20.9° |
| 出招时副手握点离轴 | < 0.001 米 | < 0.001 米 |
| 拖尾与预定采样点的最大偏差 | < 0.001 米 | < 0.001 米 |
| 存活角色脚趾骨最低高度 | 0.015 米 | 0.015 米 |
| 左脚支撑时帧间位移中位数 | 0.0041 米，19 个样本 | 0.0094 米，6 个样本 |
| 存活角色根节点最小间距 | 1.170 米 | 1.400 米 |

这些是固定回放的骨骼采样，不能覆盖所有输入组合与网格三角形。快速转身时披巾和袍摆可能短暂相交。小工具骑乘下劈的部分二维帧中，刀和马首轮廓会重叠。

## 小工具

- 已对照小红书在线文档和 1.11.1 技能。外置经典脚本、相对路径、无 WebAssembly 与外部请求。静态首屏无需等待脚本运行，分阶段准备场景与角色，控制绘制像素并在低帧率关闭倒影。切到后台暂停。
- 目录与 ZIP 通过技能自带 Python 审计，错误和警告均为 0。ZIP 根目录有 index.html，两份 JS 和五张 WebP。复核 JS 语法、禁用能力扫描、256 组轨迹、资源闭合、CRC 与入口。
- 模拟事件循环检查了双指移动和上马、暂停、技能、心法、下一阵、落败与重开。普通桌面浏览器仅辅助检查布局。创服平台模拟器、Android 真机扫码、iOS 真机扫码及端内 API、启动耗时、帧率均待验证。

## 复测

```sh
godot --headless --import
godot --headless --fixed-fps 60 -s tools/check_motion.gd -- --demo
godot --headless --fixed-fps 60 -s tools/check_motion.gd -- --demo --boss
godot --disable-vsync --fixed-fps 60 -s tools/test_inputs.gd
godot --disable-vsync --fixed-fps 60 -s tools/test_duel.gd
godot --disable-vsync --fixed-fps 60 -s tools/test_touch.gd
node tools/test_minitool.cjs
python3 tools/pack_minitool.py
```
