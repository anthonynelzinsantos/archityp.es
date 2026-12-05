# Architypes

Mémoires d'un passé (pas si) lointain.

## Content

- `content/posts/YYYYMMDD_slug/` — main content published every 3 days
  - `index.md` front matter: `title`, `date`, `de` (list of location slugs), `en` (list of lettering-family slugs, optional), `slug`
  - `feature.jpg`
  - raw HTML is allowed in the text (`markup.goldmark.renderer.unsafe`); a Markdown image whose file sits in the post's folder (`![description](photo.jpg)`) is resized by the build and loaded lazily
- `content/de/<city-cc>/_index.md` — location taxonomy term (e.g. `lyon-fr`)
  - front matter `title: "City 🇫🇷"`, `pays: "France"`, `lat`, `lng` (the pin on the map)
- `content/en/<slug>/_index.md` — lettering family (taxonomy `en`, front matter key `en:`, published under `/en/`): `title`, `description`, optional `cover` (slug of an architype whose photo comes first in the family's strip)
- `content/_index.md` — the homepage texts: the "all architypes" link, and the eyebrow, title and lead of the Villes and Fonderie sections
- `content/tous/_index.md` — the full wall at `/tous/`: `title`, `eyebrow`, `description`
- `content/de/_index.md` and `content/en/_index.md` — the Villes and Familles index pages: `title` (also the navigation label), `eyebrow`, `lead`
- `content/about` — the About page. Its first paragraph is the large opening statement; every `##` heading starts a block (it gets an anchor, `/about/#hébergement`)
- `content/404` — the error page (`type: notfound`, its own layout, but the same banner and column as About): its `title` is the page's title and heading, with no eyebrow; the horizontal `feature.jpg` is cropped to the banner the title stands on, and its credit is `feature_image_caption`, shown in the folded credit pill; the text is the opening statement, with the two links under it
- `content/footer/_index.md` — the footer, never published as a page: each `##` heading is a column, its Markdown below is the column's text
- `content/caracteres/_index.md` and `content/caracteres/<name>/index.md` — the typefaces (category "Caractères"), one page bundle each (see below)
- `content/licences/index.md` — the licence texts (`type: licences`); a `##` heading per licence, no intro heading

### Texts

Two kinds of text, two places:

- Text that belongs to a page or to the site's content is Markdown under `content/`: the homepage copy, the eyebrow and lead of each index page, the About page, the footer, the typefaces. `{n}` in the homepage title and in the leads is replaced by the template (the number of cities, the number of architypes).
- Interface text (button and `aria-label`s, including the marquee's, the 404's "back to the homepage" link, filter labels, the viewer's hints, the photo credit line, the map's messages, the words "architype" and "architypes") is in `themes/architypes/i18n/fr.yaml`, read by the templates through `i18n`. A string can use `{{ .City }}`, `{{ .Title }}`, `{{ .Family }}` or `{{ .Count }}` (see the key) and plain HTML (`<kbd>`, `<a>`). `architype` and `architypes_count` have `one` and `other` forms. The scripts get what they need through `data-*` attributes (`data-singular` / `data-plural` on the wall bar, `data-text` on the maps, `data-pause` / `data-resume` on the marquee button).
- The navigation takes its labels for Villes, Familles, Caractères and À propos from those pages' own titles; only Architypes is in the i18n file.
- A link in the footer to one of the profiles listed in `params.me` (`hugo.yaml`) gets `rel="me"`, which is what Mastodon looks for.

### Families of lettering

Every architype can be filed under one or more families of lettering (a storefront can mix several): `lineale` (sans serif), `empattement` (serif, slab serifs included), `scripte` (script), `manuaire` (inspired by the nib or the brush, blackletter included), `construite` (letters constructed from tape, beams or other material) and `fantaisiste` (everything else). Add, rename or reorder them by editing `content/en/`; a family appears on the site once at least one architype is filed under it.

- `en:` absent → not classified yet.
- `en: []` → reviewed, no legible lettering (so it stops showing up in the triage).

## Publishing

`.github/workflows/publish.yml` builds with Hugo and deploys via FTP on push to `main`, and daily at 17:01 UTC. Hugo doesn’t build future-dated content by default, so the backlog is committed months ahead with future dates, and the daily rebuild reveals one post every 3 days on its own.

## Authoring

- `hugo server` — local preview
- `archetypes/new-post.sh` — interactive, one post at a time. Prompts for title/date/location/slug, creates the folder + `index.md`. Photo has to be dropped in by hand. (No family prompt: classify afterwards.)
- `tools/batch-editor/` — local web UI for batch creation.
  - `node tools/batch-editor/server.js` → opens `http://127.0.0.1:4747`
  - drop exported photos in `_inbox/` (gitignored)
  - pick a photo, fill the form, submit — writes the post + moves the photo in as `feature.jpg`, after removing its location metadata (GPS, city, region, country) and writing the author and licence into its EXIF (`Artist`, `Copyright`) and, where it has them, its XMP and IPTC (`jpeg-meta.js`)
  - date auto-advances by 3 days, location dropdown reuses/creates `de` terms, undo button for the last entry
  - a new location is geocoded through OpenStreetMap's Nominatim (only the city name and country code are sent) so it gets its pin on the map without typing coordinates; offline, it is created without one
  - the form has a "Lettres de l’enseigne" picker, and the posts list marks architypes that are still to classify
  - **Classer les lettres** (button in the header): triage mode that walks through the architypes without an `en` key, one large photo at a time. `1`–`6` tick families (in the order of the form's picker: alphabetical by title), `⏎` validates, `0` records "no legible lettering", `S` skips, `←` goes back, `Esc` quits. Each validation writes only the `en:` key of that post.

## Design (2027)

### Pages

- `/` — homepage: the motto and the wordmark, standing on a row of the latest 24 architypes that scrolls slowly by itself and loops (it pauses on hover, touch and focus, has a pause button, and stays still with reduced motion), with a "tous les architypes ☞" link under it; **Villes** (a typographic index next to a map of Europe; names are sized by rank, so each step in the number of architypes is one step in size); **Caractères** (a card per typeface, linking to its page).
- `/caracteres/` and `/caracteres/<name>/` — the typefaces. The index is a list of cards; a typeface page is a regular page (not a viewer): see "Typefaces" below.
- `/licences/` — the full licence texts, from `content/licences/index.md`: each `##` heading (Personnelle, Professionnelle) is one panel, and a segmented control at the top switches between them (the choice is kept in the URL hash, so `/licences/#professionnelle` can be linked; without JavaScript the panels are stacked). The heading text gives the anchor, so renaming a heading changes the link to put in a licence's `terms`.
- `/tous/` — the full wall. The place select (grouped by country, then alphabetical within each country) and the family chips are plain navigation: a place leads to `/de/<place>/`, a family to `/en/<family>/`, so a single filter never uses a query string.
- `/de/` and `/de/<place>/` — places. A place page filters by family in place, and the choice is kept in the URL (`/de/lyon-fr/?en=scripte`) so a combination can be linked; changing the place navigates to the other place page.
- `/en/` and `/en/<family>/` — families of lettering ("architypes de Lyon" at `/de/lyon-fr/`, "architypes en scriptes" at `/en/scripte/`). The `/en/` index is one row per family, the family with the most architypes first (ties alphabetical; the chips on the walls follow the same order): only its title links to the family page, and the row is a sideways-scrolling strip of square thumbnails of every architype in the family (the `cover` one first, then at most two per city before the rest, so the first thumbnails vary) that open the viewer like anywhere else; images load lazily as the strip scrolls. On a narrow screen the title sits above the strip. A family page filters by city in place, kept in the URL (`/en/scripte/?de=lyon-fr`); changing the family navigates.
- `/<slug>/` — one architype. Opens as a viewer over the wall: the photo on the left, filling the box from top to bottom (the box takes the shape of the photo), with the photo credit folded into a small "i" in its bottom-right corner (like the map's attribution; click it to unfold), and a sheet on the right (title, text, chips linking to the place and family pages, date). The whole box grows from its thumbnail and shrinks back into it (View Transitions, where supported). ← → (or J K, or swipe) slide to the neighbouring architypes, which are preloaded. Click the photo to zoom, then move the cursor to explore it and click again to release; on a touch screen, tap, drag and pinch. Esc releases the zoom, then closes the viewer; on a phone, swipe down to close. A line explaining these gestures stays pinned to the bottom of the sheet while the text above it scrolls. On a phone the box keeps a margin so the site shows around it.
- `/about/` — a regular page, not a viewer: the title stands on a banner (with the same folded credit as the viewer's photos, in its bottom-right corner), then the opening statement and the blocks, set in the same column as a typeface page's text (the column on the left stays empty on desktop; the text takes the full width under 860px), the blocks in two columns. The 404 page and `/licences/` follow the same rule: static pages have no eyebrow.

The wall renders every architype at once (lazy images) and filters in the browser, so there is no pagination or infinite scroll any more.

### Typefaces

Each typeface is a page bundle in `content/caracteres/<name>/`:

- `feature.jpg` — the featured image: the banner under the title, and the card's photo on the homepage and on `/caracteres/`.
- `index.md` front matter: `title` (the name), `description` (the intro, under the title; also the meta description and the card's blurb), `weight` (order of the cards), `inspired_by` (slug of the architype), `status` and `release` (the pill), `glyphs` (a list of `title` and `chars`: the groups of the character table), `licenses` (a list of `title`, `price`, `url` (the buy link), `terms` (link to the full licence text, for instance `/licences/#personnelle`) and `description`, which is Markdown and may hold a list: one block each, with its own buy button). Without `licenses` there is no licences section and no floating button. Text below the front matter is the body copy.
- Specimens: images named `specimen-*.jpg` in the folder, with `alt` and `caption` given in `resources` (`src`, `params`) in the front matter; they are shown in file-name order.
- Font file: drop `font.woff2` in the folder and the specimens and the character table are set in it; until then they use Dattilo as a stand-in.
- `draft: true` keeps a typeface off the site. With none published, the navigation link and the homepage block disappear. Until the foundry launches, the `/caracteres/` section, its example typeface and `/licences/` are all `draft: true`, so none of it is built; `hugo server -D` shows it.

The page shows, in order: the name standing on the banner; the status, the intro and the body copy, then the "Inspired by" block (the architype's photo, which opens the viewer, and its title), which sits in the left column on desktop and after the body copy on mobile; the specimens; the character table (JavaScript: hover, focus or tap a character to enlarge it and read its code point; arrow keys move between characters; without JavaScript the characters are plain text); the licences (`#licences`, at the bottom of the article); and a button that floats at the bottom of the window until the end of the page and scrolls to the licences, fading out while a licence's own buy button is on screen. The buy buttons are plain links: a Stripe or Mollie payment link, or any checkout URL, works without code on this site.

The interface words of these pages (section titles, "Inspired by", the button's label) are in `themes/architypes/i18n/fr.yaml` under `font`.

### Fonts

| Role | Font | Files (`themes/architypes/static/fonts/`) |
| --- | --- | --- |
| Display: wordmark, place names, titles (always weight 900) | Dattilo DJR Banner (variable, wght 200–900) | `DattiloDJRBannerVariable-VF.woff2` |
| Everything else: navigation, filters, labels, captions, article text | Forma DJR Starter Pack (variable, wght 400–700, opsz 8–72, roman and italic) | `FormaDJRVariable-VF.woff2`, `FormaDJRVariable-Italic-VF.woff2` |

Letter-spacing tokens (`--track-*`) are at the top of `themes/architypes/assets/css/screen.css`.

### Typography

`themes/architypes/assets/css/typography.css` is a typography reset in `@layer typography`, concatenated before `screen.css`. Headings are sized with container-query units (`cqi`, `cqw`) against the column they sit in.

### Colour

Colour tokens are CSS custom properties at the top of `themes/architypes/assets/css/screen.css`, with a `prefers-color-scheme: dark` override that also recolours the map.

### Map

`themes/architypes/assets/js/map.js` loads MapLibre GL (`static/vendor/`) only when a map approaches the viewport, fetches the OpenFreeMap `positron` style, strips roads and buildings, and recolours it from the CSS tokens. Pins are sized by the same rank scale as the place names in the index; hovering one lights up the other. Next to the place list the map runs from the bottom of the header to the bottom of the window and stays pinned while the list scrolls.

## Config (`hugo.yaml`)

- French (`fr-FR`), taxonomies `de` (places) and `en` (families of lettering)
- permalinks: posts at `/:slug/`, `de` terms at `/de/:contentbasename/`; the families need no rule, the `en` taxonomy is already `/en/` and its terms `/en/<slug>/`
- images resized on build (Lanczos, quality 90)
- `params.mapStyle`, `params.me` (own profile URLs that get `rel="me"` in the footer), `params.description` (the motto, used in titles, meta and the homepage)
