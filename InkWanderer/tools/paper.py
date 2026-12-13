"""Tileable cotton fibre, grain and soft sizing for the real-time paper shader."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, rotate
from PIL import Image
rng = np.random.default_rng(717)
def grain(h,w):
    g = gaussian_filter(rng.standard_normal((512,512)),(h,w),mode='wrap')
    return g/g.std()
p = np.stack([grain(.29,.29)*.15,grain(1.5,1.5)*.08+grain(6,6)*.06+grain(24,24)*.057,
              grain(.36,3)*.091+grain(4,.37)*.07+grain(1,10)*.03],axis=2)
Image.fromarray(np.uint8(np.clip(127+p*255,0,255))).save(Path(__file__).resolve().parents[1]/'assets/rice.png')
