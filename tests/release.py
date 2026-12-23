"""Check Pages content without following CTAs, submitting URLs or calling models."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
import socket
from urllib.error import URLError
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree

SITE = 'https://kit.modbapi.com/'
ROOT = Path(__file__).resolve().parents[1]
TOOLS = {'ai-coding-api-guide', 'ai-api-error-guide', 'ai-api-cost-calculator',
         'ai-model-price-tracker', 'ai-model-compare', 'ai-api-code-generator'}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def sitemap(data):
    urls = [n.text for n in ElementTree.fromstring(data).iterfind('.//{*}loc')]
    check(len(set(urls)) == len(urls), 'Duplicate sitemap URL')
    for url in urls:
        check(url.startswith(SITE) and url.endswith('/') and not urlsplit(url).query
              and not urlsplit(url).fragment, f'Noncanonical URL: {url}')
    return set(urls)


def live(url):
    for attempt in range(2):
        try:
            with urlopen(url, timeout=20) as response:
                check(response.status == 200 and response.url == url, f'Not served directly: {url}')
                return response.read()
        except (URLError, socket.timeout) as error:
            if attempt or not isinstance(getattr(error, 'reason', error), socket.timeout):
                raise RuntimeError(f'Failed to fetch {url}: {error}') from error


class Page(HTMLParser):
    def __init__(self, url, data):
        super().__init__()
        self.url = url
        self.canonicals = []
        self.schemas = []
        self.assets = set()
        self.links = set()
        self.title = ''
        self.h1 = ''
        self.capture = None
        self.feed(data.decode('utf-8'))
        self.close()
        check(self.canonicals == [url], f'Canonical mismatch: {url}')
        check(url in self.schemas, f'JSON-LD mismatch: {url}')
        check(self.title.strip() and self.h1.strip(), f'Missing title or H1: {url}')

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('title', 'h1'):
            self.capture = tag
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonicals.append(a['href'])
        if tag == 'script' and a.get('type') == 'application/ld+json':
            self.capture = 'script'
        if tag == 'script' and 'src' in a:
            self.assets.add(urljoin(self.url, a['src']))
        if tag == 'link' and a.get('rel') == 'stylesheet':
            self.assets.add(urljoin(self.url, a['href']))
        if tag == 'a' and 'href' in a:
            dest = urlsplit(urljoin(self.url, a['href']))
            if dest.hostname == 'kit.modbapi.com' and dest.path.endswith('/'):
                self.links.add(dest._replace(query='', fragment='').geturl())

    def handle_data(self, data):
        if self.capture == 'script':
            self.schemas.append(json.loads(data).get('url'))
        elif self.capture == 'title':
            self.title += data
        elif self.capture == 'h1':
            self.h1 += data

    def handle_endtag(self, tag):
        if self.capture == tag:
            self.capture = None


def candidate(url):
    check(url.startswith(SITE), f'Unexpected asset: {url}')
    parts = urlsplit(url).path.strip('/').split('/')
    root = ROOT.parent / parts.pop(0) if parts[0] in TOOLS else ROOT
    path = root.joinpath(*parts)
    if url.endswith('/'):
        path /= 'index.html'
    check(root in path.resolve().parents, f'Unexpected path: {url}')
    return path.read_bytes()


def verify(mode, pool):
    if mode == 'baseline':
        urls = sitemap(live(SITE + 'sitemap.xml'))
        pages = list(pool.map(lambda url: Page(url, live(url)), sorted(urls)))
        check(len({p.title for p in pages}) == len(urls), 'Duplicate title')
        print(f'{len(pages)} live canonical pages, distinct titles and JSON-LD OK')
        return

    urls = sitemap(candidate(SITE + 'sitemap.xml'))
    changed = {SITE, SITE + 'setup/'}
    files = {SITE + 'llms-full.txt'}
    for name in sorted(TOOLS | {''}):
        base = SITE + (name + '/' if name else '')
        files.update(base + f for f in ('robots.txt', 'llms.txt', 'sitemap.xml'))
        if name:
            project = sitemap(candidate(base + 'sitemap.xml'))
            check(all(u.startswith(base) for u in project), f'Wrong mount: {base}')
            changed.update(project)
    check(changed <= urls and len(changed) == 21 and len(urls) == 40, 'Check sitemap coverage')
    if mode == 'live':
        # Stop before requesting new pages if the public directory is still stale.
        check(live(SITE + 'sitemap.xml') == candidate(SITE + 'sitemap.xml'),
              'Live sitemap differs; stop before checking new URLs or submitting to IndexNow')
    pages = [Page(url, candidate(url)) for url in sorted(changed)]
    for page in pages:
        check(page.links <= urls, f'Unlisted targets: {page.links - urls}')
        files.update(page.assets)
    reached = {SITE}
    pending = [SITE]
    links = {page.url: page.links for page in pages}
    while pending:
        new = (links[pending.pop()] & changed) - reached
        pending.extend(new)
        reached.update(new)
    check(reached == changed, f'Unreachable from Kit home: {changed - reached}')
    expected = {url: candidate(url) for url in files | changed}
    if mode == 'live':
        remaining = sorted(expected.keys() - {SITE + 'sitemap.xml'})
        for url, data in zip(remaining, pool.map(live, remaining)):
            check(expected[url] == data, f'Live file differs: {url}')
    pages.extend(pool.map(lambda url: Page(url, live(url)), sorted(urls - changed)))
    check(len({p.title for p in pages}) == len(urls), 'Duplicate title')
    print(f'{mode}: {len(changed)} changed pages, {len(files)} resources and indexes, '
          f'{len(urls - changed)} unchanged live pages OK')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['baseline', 'candidate', 'live'])
    with ThreadPoolExecutor(max_workers=4) as workers:
        verify(parser.parse_args().mode, workers)
