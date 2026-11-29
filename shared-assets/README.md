# 共享游戏素材

从这里选择其他游戏可用的模型、动画、贴图、音效、字体和网页资源。原始文件和运行版分别保存，各自的许可及来源记录留在对应目录。

| 目录 | 内容 |
| --- | --- |
| `runtime/ww2-tank/` | 装甲战线可直接导入 Godot 的坦克、直升机、飞机、步兵、道具、预览和字体 |
| `runtime/wenfeng-web/` | 问锋和长坂行共用的角色、武器、坐骑、动画、场景、音效、特效和字体 |
| `source/` | 吴魏蜀角色、坐骑与武器原件，以及 KayKit、Quaternius、CMU 等动作来源、标定文件和许可 |
| `web/` | 加载页、地形背景和图标 |
| `local/` | 现有工作区的 Tripo 输出、参考包和本地模型检验快照 |

Godot 的 `res://` 引用保持原路径。Web 构建会把所需文件同步进项目再导出。首次直接打开编辑器前，从仓库根目录运行 `python3 tools/materialize_assets.py ww2-tank` 或 `python3 tools/materialize_assets.py wenfeng-web`。长坂行使用同一个问锋 Godot 项目，也可传 `changban-rpg`。修改可复用文件时，以本目录的文件为准。

`local/` 在当前磁盘上保存，GitHub 提交包含运行版和原已纳入 Git 的来源素材。Godot 缓存和各网站的 `dist/` 由项目分别生成。
