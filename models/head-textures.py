"""Prepare the head scan's textures for Mihir's head (run once; the outputs are committed).

Source: the LPS head scan by Lee Perry-Smith, (c) I-R Entertainment Ltd (Infinite-Realities), CC BY 3.0
(https://creativecommons.org/licenses/by/3.0/), via the McGuire Computer Graphics Archive and three.js.

  python3 models/head-textures.py /path/to/lps public/models/head

Writes:
  skin.jpg   the colour map re-toned to Mihir's skin: each channel keeps the scan's own variation (pores,
             blotches, the redder lips, the darker lids), scaled about the face's mean onto his albedo.
  rough.jpg  roughness from the scan's specular map: oily (glossier) where the scan is shiny.
  normal.jpg the scan's tangent-space normal map, copied.
"""
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

SKIN = np.array([0x8A, 0x6B, 0x5A], float) / 255   # Mihir's skin albedo, the same as the arms (room.js M.skin)

col = np.asarray(Image.open(src / 'Map-COL.jpg').convert('RGB')).astype(float) / 255
lin = col ** 2.2                                      # work in linear light
face = lin[150:600, 330:700].reshape(-1, 3)           # forehead to chin (pixel rows/cols of the face in the map)
mean = face.mean(0)

# per channel: the pixel relative to the face mean, softened (0.85) so the scan's paler blotches don't dominate
rel = (lin / mean) ** 0.85
# keep a little less of the scan's red/blue spread than its lightness, so his skin stays warm and even
lum = (rel * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
rel = lum + (rel - lum) * 0.35
skin = np.clip((SKIN ** 2.2) * rel, 0, 1) ** (1 / 2.2)
Image.fromarray((skin * 255).round().astype(np.uint8)).save(out / 'skin.jpg', quality=92)

spec = np.asarray(Image.open(src / 'Map-SPEC.jpg').convert('L').filter(ImageFilter.GaussianBlur(1.5))).astype(float) / 255
s = (spec - spec.mean()) / (spec.std() + 1e-6)
rough = np.clip(0.58 - 0.08 * s, 0.4, 0.78)
Image.fromarray((rough * 255).round().astype(np.uint8)).convert('RGB').save(out / 'rough.jpg', quality=90)

shutil.copy(src / 'Infinite-Level_02_Tangent_SmoothUV.jpg', out / 'normal.jpg')
shutil.copy(src / 'LeePerrySmith.glb', out / 'head.glb')
print('face mean (linear)', mean.round(3), 'skin out mean', skin[150:600, 330:700].reshape(-1, 3).mean(0).round(3))
