"""Pone una versión (?v=...) a todos los CSS y JS de las páginas, para que el navegador descargue
los archivos nuevos después de cada actualización (el hosting los guarda en caché por un año).

    python tools/stamp_assets.py dist            → versión con la fecha y hora actual
    python tools/stamp_assets.py dist 202612090900
"""
import re
import sys
import time

root = sys.argv[1] if len(sys.argv) > 1 else 'dist'
stamp = sys.argv[2] if len(sys.argv) > 2 else time.strftime('%Y%m%d%H%M')
pages = ['index.html', 'cuenta.html', 'admin.html', 'privacidad.html', 'licencia.html', 'lib/calendario.html', 'lib/marca.html']
pat = re.compile(r'((?:href|src)="(?:\./)?(?:css|js)/[\w.\-]+\.(?:css|js))(?:\?v=[\w.\-]+)?"')
for page in pages:
    p = root + '/' + page
    try:
        s = open(p, encoding='utf-8').read()
    except FileNotFoundError:
        continue
    s2, n = pat.subn(lambda m: m.group(1) + '?v=' + stamp + '"', s)
    open(p, 'w', encoding='utf-8', newline='\n').write(s2)
    print(page, n)
print('version', stamp)
