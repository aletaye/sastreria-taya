# Arma los íconos de la aplicación del back-office a partir de un PNG cuadrado de 1024 × 1024.
# Uso:  python backoffice/app/iconos.py ruta/al/icono.png      (necesita Pillow: pip install pillow)
import sys, pathlib
from PIL import Image
aca = pathlib.Path(__file__).parent
i = Image.open(sys.argv[1]).convert("RGB").resize((1024, 1024), Image.LANCZOS)
i.resize((512, 512), Image.LANCZOS).save(aca / "icono-recortable-512.png", optimize=True)  # Android le da su forma
c = i.crop((92, 92, 932, 932))                                                            # más de cerca, para el resto
for n in (512, 192, 180):
    c.resize((n, n), Image.LANCZOS).save(aca / f"icono-{n}.png", optimize=True)
