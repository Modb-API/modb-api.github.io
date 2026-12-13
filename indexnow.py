"""Submit the live sitemap or selected changed URLs after a Pages deployment."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

root = Path(__file__).parent
if (root/'docs/sitemap.xml').exists():
    root = root/'docs'
sitemap = (root/'sitemap.xml').read_bytes()
urls = [node.text for node in ET.fromstring(sitemap).iterfind('.//{*}loc')]
base = urls[0]
if base not in ('https://kit.modbapi.com/', 'https://guide.modbapi.com/'):
    raise ValueError('Unexpected site')
keys = [p for p in root.glob('*.txt') if re.fullmatch('[a-f0-9]{32}', p.stem)]
key_file, = keys
key = key_file.stem
for file in ['sitemap.xml', key_file.name]:
    with urlopen(base+file, timeout=30) as response:
        if response.read() != (root/file).read_bytes():
            raise ValueError('Deployment is not live: '+file)
selected = sys.argv[1:] or urls
if not 0 < len(selected) <= 10000 or not set(selected) <= set(urls) or not all(u.startswith(base) for u in selected):
    raise ValueError('Use canonical URLs from the published sitemap')
body = dict(host=urlsplit(base).hostname, key=key, keyLocation=base+key_file.name, urlList=selected)
req = Request('https://api.indexnow.org/indexnow', data=json.dumps(body).encode(), headers={'Content-Type':'application/json; charset=utf-8'})
with urlopen(req, timeout=30) as response:
    print(base,len(selected),'HTTP',response.status)
