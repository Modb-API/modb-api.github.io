"""Read-only local preview. Run from the Kit checkout next to the six tool repos."""
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
TOOLS = {'ai-coding-api-guide', 'ai-api-error-guide', 'ai-api-cost-calculator',
         'ai-model-price-tracker', 'ai-model-compare', 'ai-api-code-generator'}


class Kit(SimpleHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        names = url.path.strip('/').split('/')
        root = ROOT.parent / names.pop(0) if names[0] in TOOLS else ROOT
        if any(part.startswith('.') or '%' in part for part in names):
            return self.send_error(404)
        path = root.joinpath(*names)
        if path.is_dir():
            if not url.path.endswith('/'):
                self.send_response(301)
                self.send_header('Location', url._replace(path=url.path+'/').geturl())
                self.end_headers()
                return
            path /= 'index.html'
        if not path.is_file() or root not in path.resolve().parents or path.suffix not in {'.js', '.html', '.css', '.xml', '.txt'}:
            return self.send_error(404)
        data = path.read_bytes()
        # Only rewrite navigation, not canonicals or the JSON-LD public URLs.
        if path.suffix == '.html':
            mounts = '|'.join(sorted(TOOLS | {'setup'})).encode()
            data = re.sub(rb'(<a\b[^>]*?href=")https://kit\.modbapi\.com/(?=\?|"|(?:'+mounts+rb')/)',
                          rb'\1/', data)
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(str(path))+'; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        if self.command == 'GET':
            self.wfile.write(data)

    do_HEAD = do_GET

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 4312), Kit).serve_forever()
