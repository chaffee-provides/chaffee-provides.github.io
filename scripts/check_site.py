"""Check that the site works: every page loads, the data is good, and pages draw without errors.

    python scripts/check_site.py                                  # the live site, quick HTTP checks
    python scripts/check_site.py --live --browser                 # the live site, everything (what the hourly check runs)
    python scripts/check_site.py --base http://localhost:8000/ --browser   # a local copy (what pull requests run)

--live adds the checks that only make sense on chaffeeprovides.org itself: http forwards to https, www forwards
to the bare domain, and the certificate is not about to expire.
--browser opens every page in the sitemap in a headless Chrome (needs `pip install playwright` and
`python -m playwright install chromium`) and fails on a JavaScript error, a failed request for one of the
site's own files or a library, or a page that did not draw (no pins on the map, no cards in the directory,
a listing without its heading).

Prints what it found, writes it as Markdown to --report if given, and exits 1 if anything failed. Each web
request is tried three times before it counts as failed, so a single network blip is not an alert.
"""
import argparse, datetime, json, os, re, socket, ssl, sys, time, urllib.error, urllib.request
import xml.etree.ElementTree as ET
from urllib.parse import urljoin, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
sys.path.insert(0, HERE)
SITE = "https://chaffeeprovides.org/"
PAGES = ["", "find-food.html", "directory.html", "list-your-business.html"]
UA = "Mozilla/5.0 (compatible; chaffee-provides-site-check; +https://chaffeeprovides.org/)"
CERT_DAYS = 14
MAX_BAD_PAGES = 5   # when this many pages are broken the cause is shared; stop, so the check still ends in minutes
# Requests that may fail without the site being broken: analytics, fonts and map tiles (the map still works
# without some tiles; the check that pins appear covers a map that did not load at all).
IGNORE_HOSTS = ("googletagmanager.com", "google-analytics.com", "analytics.google.com", "fonts.googleapis.com",
                "fonts.gstatic.com", "tile.openstreetmap.org", "arcgisonline.com")

failures, warnings, notes = [], [], []


def fail(msg): failures.append(msg); print("FAIL  " + msg)
def warn(msg): warnings.append(msg); print("warn  " + msg)
def ok(msg): notes.append(msg); print("ok    " + msg)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None


def fetch(url, follow=True, tries=3):
    """(status, headers, body bytes) after up to three tries; status 0 means no answer at all."""
    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    last = (0, {}, b"")
    for i in range(tries):
        try:
            r = opener.open(urllib.request.Request(url, headers={"User-Agent": UA, "Cache-Control": "no-cache"}), timeout=30)
            return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            last = (e.code, dict(e.headers), e.read())
            if e.code < 500 and e.code != 429:
                return last
        except Exception as e:   # timeouts, DNS, connection reset
            last = (0, {}, str(e).encode())
        time.sleep(5 * (i + 1))
    return last


def text(b): return b.decode("utf-8", "replace")


def local(url, base):
    """A sitemap address (always on chaffeeprovides.org) as an address on the copy being checked."""
    return base + url[len(SITE):] if url.startswith(SITE) else url


def check_http(base):
    s, _, b = fetch(base + "robots.txt")
    if s != 200:
        fail("robots.txt answered %s" % s)
    elif re.search(r"(?im)^\s*disallow:\s*/\s*$", text(b)):
        fail("robots.txt blocks the whole site from search engines")
    elif "sitemap.xml" not in text(b):
        warn("robots.txt does not point to the sitemap")

    s, _, b = fetch(base + "sitemap.xml")
    urls = []
    if s != 200:
        fail("sitemap.xml answered %s" % s)
    else:
        try:
            ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
            urls = [e.text.strip() for e in ET.fromstring(b).findall("s:url/s:loc", ns)]
        except ET.ParseError as e:
            fail("sitemap.xml is not valid XML (%s)" % e)
    for p in PAGES:
        if SITE + p not in urls:
            urls.insert(0, SITE + p)

    bad = 0
    for u in urls:
        s, _, b = fetch(local(u, base))
        u = local(u, base)
        t = text(b)
        if s != 200:
            fail("%s answered %s" % (u, s)); bad += 1
        elif not re.search(r"<title>[^<]+</title>", t):
            fail("%s has no title" % u); bad += 1
        elif re.search(r'<meta[^>]+name="robots"[^>]+noindex', t, re.I):
            fail("%s tells search engines not to list it (noindex)" % u); bad += 1
    if not bad:
        ok("%d pages from the sitemap load, each with a title and open to search engines" % len(urls))

    fmt = None
    s, _, b = fetch(base + "assets/app.js")
    if s != 200:
        fail("assets/app.js answered %s" % s)
    else:
        m = re.search(r"supportedFormat:\s*(\d+)", text(b))
        fmt = int(m.group(1)) if m else None
    s, _, _ = fetch(base + "assets/site.css")
    if s != 200:
        fail("assets/site.css answered %s" % s)

    d = None
    s, _, b = fetch(base + "data/chaffee-provides.json")
    if s != 200:
        fail("the listings data (data/chaffee-provides.json) answered %s" % s)
    else:
        try:
            d = json.loads(b)
        except ValueError as e:
            fail("the listings data is not valid JSON (%s)" % e)
    if d:
        got = d.get("export", {}).get("format_version")
        counts = {k: len(d.get(k) or []) for k in ("producers", "markets", "access_points", "outlets")}
        if fmt is not None and got != fmt:
            fail("the listings data is format %s but the site's script expects format %s: every page would show an error" % (got, fmt))
        if not counts["producers"]:
            fail("the listings data has no producers")
        else:
            ok("listings data loads: %s (release %s)" % (", ".join("%d %s" % (n, k.replace("_", " ")) for k, n in counts.items()),
                                                        d.get("export", {}).get("release")))
        check_opt_outs(d)
    for name in ("photos", "descriptions", "chaffee-county"):
        s, _, b = fetch(base + "data/%s.json" % name)
        try:
            ok_json = s == 200 and json.loads(b) is not None
        except ValueError:
            ok_json = False
        if not ok_json:
            fail("data/%s.json does not load as JSON (answered %s)" % (name, s))
    s, _, b = fetch(base + "data/photos.json")
    if s == 200:
        missing = []
        for slug, ph in (json.loads(b).get("photos") or {}).items():
            if fetch(base + ph["file"], tries=2)[0] != 200:
                missing.append(ph["file"])
        if missing:
            fail("%d listing photos are missing: %s" % (len(missing), ", ".join(missing[:5])))

    old = json.load(open(os.path.join(HERE, "old_urls.json"), encoding="utf-8"))
    paths = list(old["pages"]) + ["provider/%s/" % k for k in old["providers"]]
    def forwards(p):
        # a redirect page, or (once listings have their own pages) the listing itself
        s, _, b = fetch(base + p, tries=2)
        return s == 200 and re.search(r'http-equiv="refresh"|data-slug=', text(b))
    broken = [p for p in paths if not forwards(p)]
    if broken:
        fail("%d old-site addresses no longer forward: %s" % (len(broken), ", ".join(broken[:5])))
    else:
        ok("all %d old-site addresses forward" % len(paths))

    s, _, _ = fetch(base + "this-page-does-not-exist-%d/" % int(time.time()), tries=1)
    if s != 404:
        fail("a missing page answered %s instead of 404" % s)
    return urls


def check_opt_outs(d):
    try:
        import opt_outs
        blob = json.dumps(d, ensure_ascii=False).lower()
        hits = [(e["name"], t) for e in opt_outs.load_table() for t in opt_outs.terms(e) if t in blob]
    except Exception as e:   # the table itself is checked by CI; here we only look at what is served
        warn("could not run the opt-out check (%s)" % e)
        return
    for name, t in hits:
        fail("%s opted out but appears in the served listings data (%r)" % (name, t))


def check_live():
    s, h, _ = fetch("http://chaffeeprovides.org/", follow=False)
    loc = h.get("Location") or h.get("location") or ""
    if s not in (301, 308) or not loc.startswith("https://chaffeeprovides.org"):
        fail("http://chaffeeprovides.org does not forward to https (answered %s %s)" % (s, loc))
    s, h, _ = fetch("https://www.chaffeeprovides.org/", follow=False)
    loc = h.get("Location") or h.get("location") or ""
    if s not in (301, 308) or not loc.startswith("https://chaffeeprovides.org"):
        fail("www.chaffeeprovides.org does not forward to chaffeeprovides.org (answered %s %s)" % (s, loc))
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection(("chaffeeprovides.org", 443), timeout=20) as sock:
            with ctx.wrap_socket(sock, server_hostname="chaffeeprovides.org") as tls:
                end = datetime.datetime.strptime(tls.getpeercert()["notAfter"], "%b %d %H:%M:%S %Y %Z")
        days = (end - datetime.datetime.utcnow()).days
        if days < CERT_DAYS:
            fail("the https certificate expires in %d days (%s)" % (days, end.date()))
        else:
            ok("https certificate is valid for %d more days" % days)
    except Exception as e:
        fail("could not check the https certificate (%s)" % e)


def check_browser(base, urls):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        fail("--browser needs Playwright: pip install playwright && python -m playwright install chromium")
        return
    own = urlsplit(base).netloc
    bad_pages = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(user_agent=UA + " HeadlessChrome", viewport={"width": 1280, "height": 900})
        for u in urls:
            page = ctx.new_page()
            problems = []
            page.on("pageerror", lambda e, p=problems: p.append("script error: %s" % e))
            page.on("console", lambda m, p=problems: m.type == "error" and not any(h in (m.location or {}).get("url", "") for h in IGNORE_HOSTS)
                    and p.append("console error: %s" % m.text[:200]))
            def failed(req, p=problems):
                host = urlsplit(req.url).netloc
                if not any(host.endswith(h) for h in IGNORE_HOSTS):
                    p.append("request failed: %s (%s)" % (req.url[:120], req.failure))
            page.on("requestfailed", failed)
            page.on("response", lambda r, p=problems: r.status >= 400 and urlsplit(r.url).netloc == own
                    and p.append("%s answered %s" % (r.url[:120], r.status)))
            try:
                page.goto(local(u, base), wait_until="load", timeout=45000)
                drawn(page, u, problems)
            except Exception as e:
                problems.append("did not finish loading (%s)" % str(e).splitlines()[0][:160])
            for msg in problems:
                fail("%s: %s" % (local(u, base), msg))
            bad_pages += bool(problems)
            page.close()
            if bad_pages >= MAX_BAD_PAGES:
                rest = len(urls) - urls.index(u) - 1
                if rest:
                    fail("stopped after %d broken pages; %d more pages not checked" % (bad_pages, rest))
                break
        browser.close()
    if not bad_pages:
        ok("all %d pages draw in a browser with no errors" % len(urls))


def drawn(page, u, problems):
    """Wait for the page's own script to finish drawing; note what is missing."""
    path = urlsplit(u).path + ("?" + urlsplit(u).query if urlsplit(u).query else "")
    def wait(sel, what):
        # A page whose script already failed will not draw: do not sit out the full wait on it.
        try:
            page.wait_for_selector(sel, timeout=3000 if problems else 15000)
        except Exception:
            problems.append("did not draw: %s" % what)
    if path.endswith("find-food.html"):
        wait(".leaflet-marker-icon", "no pins on the map")
    elif path.endswith("directory.html"):
        wait("#cards a", "no listings in the directory")
    elif "provider" in path:
        wait(".pager", "the full listing (the script did not finish)")   # only the script draws the previous / next bar
    else:
        wait("h1", "no heading")
    page.wait_for_timeout(500)
    body = page.inner_text("body")
    for bad in ("Could not load", "We couldn't find that listing"):
        if bad in body:
            problems.append("shows \"%s\"" % bad)


def report(path, base):
    when = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
    lines = ["**Site check of %s at %s**" % (base, when), ""]
    if failures:
        lines += ["### Failed (%d)" % len(failures)] + ["- " + f for f in failures] + [""]
    if warnings:
        lines += ["### Warnings"] + ["- " + w for w in warnings] + [""]
    lines += ["### Passed"] + ["- " + n for n in notes]
    out = "\n".join(lines) + "\n"
    if path:
        with open(path, "w", encoding="utf-8") as f:
            f.write(out)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", default=SITE, help="the copy of the site to check (default: the live site)")
    ap.add_argument("--live", action="store_true", help="also check https, www and the certificate")
    ap.add_argument("--browser", action="store_true", help="also open every page in a headless browser")
    ap.add_argument("--report", help="write the result as Markdown to this file")
    a = ap.parse_args()
    base = a.base if a.base.endswith("/") else a.base + "/"
    urls = check_http(base)
    if a.live:
        check_live()
    if a.browser:
        check_browser(base, urls)
    report(a.report, base)
    print("\n%d failed, %d warnings" % (len(failures), len(warnings)))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
