# Chaffee Provides: website

The front end of [ChaffeeProvides.org](https://chaffeeprovides.org), Guidestone Colorado's local-food
directory for Chaffee County. This repo is **only the website**: pages, styles and scripts, hosted on
GitHub Pages in place of the old WordPress site. It holds no scraping or data pipeline.

## Where the data comes from

The producer data lives in [colorado-open-food-web](https://github.com/open-food-web/colorado-open-food-web).
The Food Web publishes one statewide file per release (`open-food-web.json`, format described in its
`docs/EXPORTS.md`), not a file per site. This site pins a release and applies its own scope when it syncs:
`scripts/scope.json` holds the county, the producer types and shop kinds shown, and the per-producer choices.
The site keeps the result in `data/chaffee-provides.json` and nothing else from the Food Web.

```bash
python scripts/sync_data.py ../colorado-open-food-web/release/open-food-web.json
python scripts/sync_data.py https://github.com/open-food-web/colorado-open-food-web/releases/download/<tag>/open-food-web.json <sha256 from MANIFEST.json>
```

The sync script refuses an export it doesn't understand (wrong format version, counts that don't match,
a hidden address that carries a street address, a file that is not the statewide one, a wrong sha256), so a bad release never reaches the published site.
Do not edit `data/chaffee-provides.json` by hand. Monthly updates and Guidestone's review happen in the
Food Web repo, not here. `data/photos.json`, `assets/photos/` and `data/descriptions.json` are this site's own: photos and business
descriptions reused from the old site with Guidestone's permission (thumbnails in `assets/photos/thumb/`). None of
it goes into the Food Web. `python scripts/import_descriptions.py <wordpress-export.xml>` rebuilds the descriptions file.

## Businesses that opted out

`scripts/opt_outs.json` is the table of businesses that have opted out of Chaffee Provides (today: The Triangle Oasis).
It is a permanent block, separate from `scope.json` (which only hides what is closed or not wanted):

- `sync_data.py` removes an opted-out business, its shops and its market-vendor links from every release it syncs,
  then fails if any trace is left.
- `build_export.py` does the same for the Guidestone snapshot, before and after it writes the files.
- `python scripts/opt_outs.py check` reads every published file (data, descriptions, photos, the snapshot, the pages and
  scripts) and fails if a name, alias, Food Web id, slug, web address or email from the table is in any of them. A GitHub
  Action runs it, and `python -m unittest scripts/test_opt_outs.py`, on every pull request and push to `main`.
- `python scripts/opt_outs.py list` shows the table. `python scripts/opt_outs.py apply` cleans the data files in place.

To add a business: add an entry with its name, aliases (including its shops and stands), Food Web ids and slugs, web
addresses and email, who relayed the opt-out and when. Never delete an entry; to reverse one, set `reinstated_on` once
Guidestone has said so in writing. The Food Web should also record the opt-out in its entity registry (decision
`opted_out`, reason `owner_opt_out`) so other products built from it do the same.

## Pages

| Page | What it is |
|---|---|
| `find-food.html` | The map: one pin per place to buy, filters, search, faded pins for places not yet confirmed |
| `directory.html` | Scrolling card list with the same filters and a search box with suggestions |
| `provider.html?slug=` | One business: photo, every place to find them with hours, contact, sources, suggest-an-update and remove buttons |
| `list-your-business.html` | Prototype form (opens an email) with a hidden spam trap |

## Scope (agreed with Guidestone, Oct 2026)

Producer map, producer directory (cards, category filters, name and address search), About, Contact,
and the list-your-business form. Not included: Spotlight blog (dropped), food assistance schedule
(possible later), restaurants (off for now).

## To talk to Guidestone about



- **Who owns the business descriptions.** They came from what each business submitted to the old site, and they

  live only in this repo. It would help to have Guidestone's okay (ownership or a clear license) to show them

  in other places too, such as the Food Web or other sites. That can wait; for now they stay here.



## Ideas for later

- **Season tags.** A small tag on a way to buy ("Closing for the season soon", "Opens for the season soon")
  that appears by itself for about a month before a place's season ends or starts. The export already has
  `season_start` / `season_end` on each location but they are empty today, so this needs those dates filled in
  during the monthly review first. Not built yet.

## Run locally

```bash
npx serve . -l 3011
```

`serve.json` turns off clean-URL redirects, which would drop `?id=` query strings.

## Hosting

GitHub Pages from `main`. The custom domain is set with a `CNAME` file once Guidestone controls the
DNS for chaffeeprovides.org. Cost: the domain only. GitHub Pages is free for public repos.

## Search engines

- `robots.txt` points search engines to `sitemap.xml`, which lists the four pages and every listing.
- `scripts/build_seo.py` rebuilds `sitemap.xml` and runs by itself at the end of every data sync.
- The same script builds the redirects from the old WordPress site's addresses (`about/`, `provider/<slug>/`
  and so on, listed in `scripts/old_urls.json`). GitHub Pages cannot send real redirects, so each is a tiny
  page that forwards at once. An old listing with no page on the new site goes to the home page. Anything else that no longer
  exists gets `404.html`.
- Do not put `noindex` back on the live pages: it removes the site from Google.

## Checks and alerts

- **Before anything merges** (`.github/workflows/opt-outs.yml`, "Checks"): the opt-out check and its tests; the
  built files (`python scripts/build_seo.py`) are up to date; and every page in the sitemap loads and draws in a
  headless browser with no errors (`scripts/check_site.py` against a local copy).
- **Every hour and after every deploy** (`.github/workflows/site-check.yml`): `scripts/check_site.py --live --browser`
  checks chaffeeprovides.org itself: every page and old address, the data and its format, photos, https, www, the
  certificate, and that every page draws. On failure it opens one issue labelled `site-check` that mentions the
  accounts in `ALERT_TO`, so GitHub emails them; it closes the issue when the site passes again.
- **Errors visitors hit** are sent to Google Analytics as `exception` events (the listings not loading, script
  errors, the site's own files not loading), and every "page not found" as a `page_not_found` event. An alert set
  up in Google Analytics turns these into email.
- Run the check yourself: `pip install playwright && python -m playwright install chromium`, then
  `python scripts/check_site.py --live --browser`.

## Before launch

- Copy photos into the repo (they are hotlinked from chaffeeprovides.org).
- Connect the list-your-business form to Guidestone's intake.
- Map basemap key: the prototype uses the Farm Trail's; use a separate key or OpenStreetMap tiles.
