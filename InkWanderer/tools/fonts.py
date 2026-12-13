"""Rebuild OFL subsets after changing the game's text."""
from pathlib import Path
from fontTools import subset
root = Path(__file__).resolve().parents[1]
text = ''.join(p.read_text() for p in (root/'scripts').glob('*.gd'))
text += ''.join(chr(i) for i in range(32,127))+'一二三四五六七八九十清淡重浓焦墨行记竹海孤影折枝斩回风破阵踏雪留痕试剑轻功闪身技出招残卷再战蜀吴客隐篁生门落笔继续暂停重来'
for name,src in [('script.ttf','Beijing/assets/fonts/ZhiMangXing.ttf'), ('serif.otf','sites/wenfeng-web/.cache/fonts/NotoSerifCJKsc-Regular.otf')]:
    subset.main([str(root.parent/src),'--text='+text, '--output-file='+str(root/'assets'/name)])
