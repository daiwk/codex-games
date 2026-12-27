# 路肩和岩壁

四组岩石扫描及材质来自 [Poly Haven](https://polyhaven.com/license)，均按 CC0 发布。

| 游戏中的模型 | 扫描资源 | 作者 |
| --- | --- | --- |
| strata | [Rock Face 01](https://polyhaven.com/a/rock_face_01) | Dario Barresi |
| crag | [Rock Face 02](https://polyhaven.com/a/rock_face_02) | Dario Barresi，Rico Cilliers 负责后期处理 |
| block | [Boulder 01](https://polyhaven.com/a/boulder_01) | Rico Cilliers |
| shale | [Rock 09](https://polyhaven.com/a/rock_09) | Jenelle van Heerden |

游戏自带两档精度的网格 `assets/rocks-outcrop.glb` 和相应的 WebP 贴图。运行时根据地形坡度和气候混合灰色与红褐色，原始材质的漫反射、法线、环境遮蔽和粗糙度保留在本地。

## 重新生成

下载上表的 1K glTF 资源，解压到同一个目录。该目录中应有四份 glTF 和相应的 BIN，贴图位于其 `textures/` 子目录。安装 Blender 5 和 cwebp 后，从 `sites/storm-run/` 运行以下命令。

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/rocks-build.py -- /path/to/scans
python3 tools/manifest.py
```
