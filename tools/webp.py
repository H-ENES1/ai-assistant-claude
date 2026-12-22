# site/ekran/*/*.png → .webp (saydamlık korunur), PNG'ler silinir. Pillow gerekir.
import glob, os
from PIL import Image
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../site/ekran/*/*.png'))):
    Image.open(f).save(f[:-4] + '.webp', 'WEBP', quality=88, method=6); os.remove(f)
