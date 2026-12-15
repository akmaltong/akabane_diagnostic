"""Скачивает картинки точек, которые ещё лежат на внешнем сайте, и вшивает их
в doctor/index.html (THERAPY_ATLAS) и shared/point-atlas.js как data:image base64.
Запускается в GitHub Actions (workflow embed-point-images.yml)."""
import base64, re, sys, urllib.request

FILES = ['doctor/index.html', 'shared/point-atlas.js']
PAT = re.compile(r'https?://[^\s"\'`)<>]+?\.(?:jpe?g|png|gif|webp)', re.I)

texts = {f: open(f, encoding='utf-8').read() for f in FILES}
urls = sorted({u for t in texts.values() for u in PAT.findall(t)})
print('remote images:', len(urls))
data = {}
for u in urls:
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        ctype = r.headers.get_content_type()
    if not ctype.startswith('image/'):
        ext = u.rsplit('.', 1)[-1].lower()
        ctype = 'image/' + ('jpeg' if ext in ('jpg', 'jpeg') else ext)
    data[u] = f'data:{ctype};base64,' + base64.b64encode(body).decode()
    print(f'  {u} -> {len(body)} bytes')

changed = 0
for f, t in texts.items():
    n = t
    for u, d in data.items():
        n = n.replace(u, d)
    if n != t:
        open(f, 'w', encoding='utf-8').write(n)
        changed += 1
        print('updated', f)
left = sum(len(PAT.findall(open(f, encoding='utf-8').read())) for f in FILES)
print('remote images left:', left)
sys.exit(1 if left else 0)
