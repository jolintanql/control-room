# Handoff: SG Control Room — Operations Map, Situation Picture & Case Workflow

## Overview

A Singapore-style police **control room** demo. It presents three screens that share one dataset:

1. **MAP** — a live operations map of Singapore with incidents, units, calls, cameras, sighting
   trails and drawn annotations.
2. **SITUATION** — a list of serious cases, and for the one you open, a situation report beside a
   case-area map.
3. **DASHBOARD** — aggregate figures.

It is a **demonstration, not a real police system**: there is no login and no access control of any
kind, and every person, case, call, photo and camera feed is invented.

The work in this bundle is mostly the **map pin system**: every marker on all three maps is drawn
from one shared builder, so a marker and its callsign label cannot drift apart at any zoom.

---

## About the Design Files

**The files in this bundle are design references created in HTML.** They are prototypes showing the
intended look and behaviour — **not production code to copy directly.**

The task is to **recreate these designs in the target codebase's existing environment** (React, Vue,
Svelte, SwiftUI, Flutter, native, whatever the project already uses) using its established patterns,
component library and state management — or, if no environment exists yet, to choose the most
appropriate framework and implement the designs there.

Two specific things must **not** be carried across literally:

- **The `Store` module.** It is a browser-local + optional-table-API data layer written for a
  no-backend demo. Replace it with the project's real data layer and API.
- **`js/live.js`.** It is a demo clock that fabricates new calls so the room looks alive. This is
  **not** a spec for production behaviour, and it must not be reimplemented as-is.

The pin geometry, colours, spacing and typography **are** intended to be reproduced closely — see
**Fidelity** below.

---

## Fidelity

**High-fidelity (hifi).** The prototypes have final colours, typography, spacing, marker geometry
and interaction behaviour. Recreate the UI closely, but express it through the target codebase's own
libraries and patterns rather than copying the HTML/CSS structure.

Exact values are given in **Design Tokens** and **The Pin System** below. Where this document states
a measured number (a marker size, a gap in px, a score cap), that number was measured from the
running prototype and is intended to be matched.

---

## Screens / Views

### Screen 1 — MAP

**Purpose:** the room's working view. Watch incidents, units and calls; draw on the map; switch the
flat 2D map to a keyless 3D vector map.

**Layout:** CSS grid, one row, three columns — left panel / map / right panel.

| Region | Size | Notes |
|---|---|---|
| Top bar | height `52px` (`--topbar-h`) | brand, screen switch, clock, tools |
| Left panel | width `320px` (`--panel-w`) | foldable, floatable, hidable |
| Map | `1fr` | a `position:relative` wrapper containing the map element at `inset:0` |
| Right panel | width `340px` (`--rpanel-w`) | as left |

The map wrapper has `isolation: isolate` so Leaflet's internal z-indexes (400–1000) cannot escape
above the panels.

**Components:**

- **Layer switches** — 11 toggle pills in the left panel: Incidents, Calls, Units, Markings,
  Sighting trail, Road cameras, Body cameras, Key places, High-risk sites, High-rise, 3D buildings.
  Defaults: all on except Road cameras, Body cameras, Key places, High-risk sites, High-rise.
- **Case list** — filter row (`Serious n` / `Open` / `All n`) then case tiles.
- **Latest calls** — newest 12 calls.
- **Drawing toolbar** (top-left of the map) — Cordon, Area, Polygon, Arrow, Route, Freehand, Pin,
  Text, Hazard, Evidence, Note, Measure, Eraser, then Export/Import GeoJSON.
- **View switcher** (top-right) — `2D` / `3D VECTOR F`, plus a `FREE · NO KEY` badge.
- **Legend** (bottom-right) — Critical, High, Fast Response Car, K9, Call location, Camera, Projected.
- **Right panel** — selected case, intel log, summary figures.

### Screen 2 — SITUATION

**Purpose:** read the situation picture for one serious case; annotate the case area.

**Two modes, driven by one state value (`view: 'list' | 'detail'`):**

- **List mode** — a board of case cards, each with a canvas thumbnail of the case area drawn from
  the same data as the big map.
- **Detail mode** — a two-column grid:

| Column | Width |
|---|---|
| Report | `46%` by default, or a stored `px` width |
| Case map | `1fr` |

The case bar across the top lists the serious cases as `JUMP TO` buttons.

**Report column contents (section order):**

1. Header — severity/status badges, case id, type, title, place, division, reported time
2. **What happened** — summary paragraph + key chips (units, calls, body cams, road cams,
   dispatch, on scene, weapon, vehicle)
3. **Person of interest** — key pictures, who/what to look for, where he may be (guesses)
4. **Calls — where each came from**
5. **Operations**
6. **Units and what they are doing**

Each section is individually foldable by clicking its heading.

**Case-area map (the "case map"):**

- A **keyless 3D vector map** (MapLibre GL + OpenFreeMap), pitched `45°`, bearing `-18°`
- `SHOW` chips: Incident, Units, Calls, Suspect seen, Cameras, Possible places, Markings, Fit case
- `SUBJECT STILLS` panel, top-left
- `RESOURCES · <case id>` panel, top-right, tabs UNITS / BODY CAMS / ROAD CAMS
- `CASE SHAPES` come from the **same shared annotations list** as the main map

### Screen 3 — DASHBOARD

Aggregate figures over the same dataset. Not the focus of this handoff.

---

## The Pin System (the core of this handoff)

**This is the part to get right.** Get it wrong and labels visibly float away from their markers —
that was the real bug this work fixed.

### The rule

> A pin is **ONE element**. The disc, the leader hairline and the name are children of that element,
> and the element is anchored to one lngLat.

A pin and its label therefore **cannot** separate: there is only one position, not two kept in sync.

**Do not** draw a label as a separate marker, tooltip or overlay positioned near the pin. That is
the approach that drifted, because two independently-positioned things can disagree.

### Marker sizes

`SIZE` in `js/pins.js` — the disc size AND (on Leaflet) the icon box size. They must agree.

| Kind | Size | Shape |
|---|---|---|
| `incident` | 30px | circle |
| `unit` | 24px | circle |
| `call` | 20px | circle |
| `camera` / `bodycam` | 20px / 18px | rounded square, radius 6px |
| `sighting` | 14px | circle |
| `projected` | 22px | circle |
| `guess` | 18px | diamond, `rotate(45deg)` |
| `anno` | 26px | circle |
| `placard` | auto | no disc — label only |

Each pin writes its own size to a CSS custom property `--ps`, and `.pin-dot` reads it:

```css
.pin-dot { width: var(--ps, 26px); height: var(--ps, 26px); }
```

### Anchor geometry

- **Disc**: centred in a box exactly `--ps` square.
- **Label offset**: `calc(var(--ps) + 7px)` from the disc edge — a **plain CSS length**, so its
  position has **no dependence on zoom**. Measured constant: **7px** across zoom 11 / 13 / 15.
- **Leader hairline**: `9px × 1.5px`, colour `color-mix(in oklab, var(--pc) 80%, transparent)`,
  starting at the disc edge.
- **`side`**: `right` or `left`. Labels are hung **away from the centre of the view** so they do not
  bury the case pins in the middle. A left-side label is mirrored (`text-align:right`, right border
  instead of left).

### Anchoring differs per map engine — read this carefully

| Engine | Wrapper class | `position` | Anchor | Box size |
|---|---|---|---|---|
| MapLibre (3D map, case map) | `.pin-wrap` | `relative` | `anchor: 'center'` | `width/height: max-content` |
| Leaflet (flat 2D map) | `.pin-leaf` | **`absolute`** (Leaflet's default) | `iconAnchor: [size/2, size/2]` | set by Leaflet from `iconSize` |

**Two traps, both of which caused real visible bugs:**

1. **MapLibre**: the element box must be `max-content`. A plain block `div` stretches to the width of
   its absolutely-positioned parent (the whole map), and MapLibre's `translate(-50%, -50%)` — which
   is a percentage **of that box** — then throws the label hundreds of pixels off its dot.
2. **Leaflet**: the wrapper must **not** set `position`. Leaflet's marker needs `position: absolute`.
   Because `app.css` loads after `leaflet.css` and `.pin-wrap` sets `position: relative`, reusing
   `.pin-wrap` for Leaflet silently knocks every marker out of position. Hence the separate
   `.pin-leaf` class, which sets background/border only.

### Visual treatment

Translucent "tinted glass", **never** flat opaque blocks:

```css
.pin-dot {
  background: color-mix(in oklab, var(--pc) 30%, rgba(0,0,0,.42));
  border: 1.5px solid color-mix(in oklab, var(--pc) 88%, #fff 12%);
  box-shadow: 0 1px 5px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.18);
  backdrop-filter: blur(5px);
}
```

`--pc` is the pin's accent. **Set it only when the caller names a colour.** For incidents it must be
left unset so `.pin-sev-*` can supply it — an inline colour outranks those classes and flattens all
four severities to one red.

**Every dot carries a white line icon inside it** (see `ICON` in `js/pins.js`). A bare glyph with no
disc is a bug.

### Icon per kind

| Kind | Icon |
|---|---|
| `unit` | `frc`→bolt, `patrol`→car, `k9`→paw, `bike`→bike, `foot`→user |
| `incident` | alert |
| `call` | phone |
| `camera` / `bodycam` | cctv / video |
| `anno` | cordon, poly, arrow, route, pen, pin, text, hazard, evidence, note |
| `projected` | none (ring only) |
| `guess` | diamond |

### Label de-cluttering — REQUIRED

Twenty units sit in tight clusters. With every name always on, the labels stack and bury the map
(measured: 30 labels at zoom 11 with every one of them overlapping a neighbour).

Algorithm (see `settle()` in `js/mapview.js`):

1. Reserve the rect of **every dot** first — a name must never be drawn across another pin.
2. Visit pins in **rank** order (higher rank wins the space).
3. If a name's rect collides, **collapse it to a small numbered tag** (`.pin-num`) that stays pinned
   beside its dot — *not* a smudge, and the dot is never hidden.
4. If even the numbered tag collides, hide the name only (`.pin-mute`); the disc stays.
5. The full name is always in the hover detail.

Ranks used: selected case `3`, unit on a case `2`, available unit `1`, camera/bodycam in use `1`.

**Where label density is gated by zoom** (names only; the disc is always drawn):

| Layer | Flat map | 3D map |
|---|---|---|
| Incident | serious, or selected, or zoom ≥ 13 | serious, or selected, or zoom ≥ 15 |
| Unit | always (thinned by `settle()`) | always |
| Call | zoom ≥ 15 | zoom ≥ 15 |
| Camera / bodycam | zoom ≥ 14.5 | zoom ≥ 14.5 |
| Key places / high-rise | zoom ≥ 13.5 | zoom ≥ 14 / 13.5 |

---

## Interactions & Behavior

### Navigation

- **Keyboard**: `1` = MAP, `2` = SITUATION, `3` = DASHBOARD; `F` = toggle 3D (on MAP);
  `Esc` = cancel drawing / close dialog.
- **Tabs** in the top bar mirror the same three screens.

### Map

- **Hover** a pin → tooltip with the full detail (the name is never truncated there).
- **Click** an incident → selects it; Critical/High open cases open their situation report.
- **Click** a unit/cam → popup with crew / status, or opens the camera.
- **Drawing**: click to place points; `Enter` or double-click finishes; `Backspace` undoes a point;
  `Esc` cancels. Freehand is press-and-drag. Cancelling a Text/Note prompt saves nothing.
- **Protected reference shapes** cannot be erased; Eraser shows a toast instead.
- **Measure** is not saved.
- **Layer toggles** persist to local storage.

### Panels

Fold, float (drag by the header), hide, and dock, per side. These states persist.

### Report sections

Click a heading to fold that section. Fold state persists per section key.

### Transitions

- Panel fold/float: `240ms` `cubic-bezier(0.22, 1, 0.36, 1)`
- Serious-incident pulse ring: `ring` / `pinring`, `2–2.2s` infinite
- Live-feed drift: `feeddrift`, slow alternating transform
- A global **Less motion** setting (also honours `prefers-reduced-motion`) stops the pulses and
  marker animation; the serious ring stays visible at reduced opacity instead of animating.

### Loading & error states

- **No basemap key** → a `BASEMAP UNAVAILABLE` notice over the flat map, plus a dismissible card
  explaining it, with a button to switch to 3D. Pins, drawing and reports all still work.
- **Tiles fail** → `MAP TILES FAILED` notice; pins still shown.
- **Map library fails to load** → the map area shows a message; the rest of the site works.
- The **3D map needs no key** (OpenFreeMap) and is offered as the fallback.

### Form validation

- **CONFIRM identification** requires a written reason, minimum 10 characters. Nothing is saved
  without it. `Esc`/cancel saves nothing.

---

## State Management

Everything below currently lives in `localStorage` under a `sg.*` key. Replace with the project's
own persistence.

| State | Values | Persisted |
|---|---|---|
| `screen` | `map` \| `sit` \| `dash` | yes |
| `theme` | `dark` \| `light` | yes |
| `textSmall` | bool (13px ↔ 14px base) | yes |
| `lessMotion` | bool | yes |
| `layers` | `{ [layerId]: bool }` | yes |
| `mapView` / `mapZoom` | centre + zoom | yes |
| `cam3d` | `{lat, lng, zoom}` — 3D camera | yes |
| `selInc` | selected incident id | yes |
| `sitView` / `sitCase` / `sitFilter` | list vs detail, open case, list filter | yes |
| `miniLayers` | the case map's own SHOW state (seeded once from the main map) | yes |
| `fold` | `{ [sectionKey]: bool }` | yes |
| `panel.<left\|right>` | `{folded, floating, hidden, left, top}` | yes |
| `report` | `{floating, w, h}` | yes |
| `basemap` | `{provider, key}` | yes |

**Data layer.** `Store` exposes `all / get / where / insert / update / remove` over a fixed set of
tables, and appends to a local overlay so the demo survives a reload. It first tries a table API at
`tables/<name>`, and falls back to seed data. Replace wholesale.

**Movement projection.** There is no tracker. `Rules.movementPair` takes the last **two** sightings
that show movement (`motion !== false`) and `Rules.lerpPos` interpolates between them over
`14000ms`. It **clamps at the last real report** and never extrapolates — the marker then reads
`LAST CONFIRMED`. Reports tagged `motion:false` are counted but never used.

**Identity matching.** `Rules.cappedScore` caps the shown score by probe clarity, and never reaches
100%:

| Clarity | Cap |
|---|---|
| High | 0.88 |
| Medium | 0.80 |
| Low | 0.62 |

Candidates always show custody status; an in-custody candidate shows an explicit warning that a
match is unlikely to be correct. **The system never decides** — only a human pressing CONFIRM with a
written reason saves an identification.

---

## Design Tokens

### Colour — dark theme (the default)

| Token | Value | Use |
|---|---|---|
| `--bg-app` | `#15110F` | app background |
| `--bg-panel` | `#1E1916` | panels |
| `--bg-raise` | `#2A231F` | raised surfaces |
| `--bg-sunk` | `#120E0C` | sunken surfaces |
| `--line` | `#3A312B` | hairlines |
| `--tx-1` | `#F3EADB` | primary text |
| `--tx-2` | `#C9BBA5` | secondary text |
| `--tx-3` | `#8F8270` | tertiary text |
| `--map-empty` | `#1A1512` | map background |
| `--glass` | `rgba(30, 25, 22, 0.88)` | floating chrome |

### Colour — light theme

| Token | Value |
|---|---|
| `--bg-app` | `#F8F1E4` |
| `--bg-panel` | `#FFFBF3` |
| `--line` | `#D9CCB3` |
| `--tx-1` | `#2A2421` |
| `--tx-2` | `#4A4339` |
| `--tx-3` | `#756B65` |
| `--map-empty` | `#E9E0CD` |
| `--glass` | `rgba(248, 241, 228, 0.86)` |

### Colour — semantic (dark)

| Token | Value | Use |
|---|---|---|
| `--sev-critical` | `#C8313A` | Critical |
| `--sev-high` | `#D9A24A` | High |
| `--sev-medium` | `#E8C282` | Medium |
| `--sev-low` | `#9DB87C` | Low |
| `--unit-frc` | `#A33A3F` | Fast Response Car |
| `--unit-patrol` | `#7FA3C6` | Patrol car |
| `--unit-k9` | `#A57828` | K9 |
| `--unit-bike` | `#6E8B52` | Motorcycle |
| `--unit-foot` | `#B6A98E` | Foot patrol |
| `--call` | `#B48AD8` | Call location |
| `--cam` | `#5FB7BE` | Camera |

Marker accents use brighter siblings on the map: `#FF4D5E`, `#FFB020`, `#34D399`, `#60A5FA`,
`#A78BFA`, `#22D3EE`.

### Type

| Role | Family | Fallbacks |
|---|---|---|
| Display | `Noto Serif SC` | `Songti SC`, `STSong`, serif |
| Body | `Inter` | system-ui, -apple-system, `Helvetica Neue`, sans-serif |
| Mono | ui-monospace | `SF Mono`, `JetBrains Mono`, Menlo, monospace |

Base body size is `13px` (`--base-fs`), or `14px` with Small-text off. Scale:
`12 / 14 / 16 / 18 / 22 / 28 / 36 / 48 / 64 / 88px`.
Pin label: name `11px/700`, letter-spacing `.04em`; sub `9.5px/500` at 62% opacity.

### Spacing / radius / shadow / motion

- Spacing, 4px base: `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96 / 128px`
- Radius: `4 / 8 / 14 / 22 / 32px`, pill `999px`. Pin disc 50% (or 6px square); label tag `7px`
- Shadow: `--shadow` in dark is `0 10px 28px -10px rgba(0,0,0,.6), 0 2px 6px rgba(0,0,0,.3)`
- Motion: `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-soft: cubic-bezier(0.4, 0, 0.2, 1)`;
  durations `140 / 240 / 420ms`

### Z-index ladder

Getting these wrong caused a real bug — pop-ups rendered under a floating panel.

| Layer | z-index |
|---|---|
| Map warnings over pins | `1100` |
| Floating panels | `8000` |
| Floating person windows | `9000` |
| Dialogs / pop-ups | `9500` |

Leaflet's own panes stay at 400–1000 inside the map's isolated stacking context.

---

## Assets

Binary assets are **not** bundled. Paths are relative to the project root:

| Path | What it is | Source |
|---|---|---|
| `assets/poi/PI-01-full-face.jpg` | POI-01 still, full face | Generated still |
| `assets/poi/PI-01-left-profile.jpg` | POI-01 still, left profile | Generated still |
| `assets/poi/PI-01-wide-context.jpg` | POI-01 still, wide / context | Generated still |
| `assets/poi/PI-02-full-face.jpg` | POI-02 still, full face | Generated still |
| `assets/poi/PI-02-rear-clothing.jpg` | POI-02 still, rear / clothing | Generated still |
| `assets/cams/*.jpg` / `*.mp4` | Body-cam and road-cam frames | Generated |

**Every photo is a made-up still.** The UI states this. Do not substitute real people's images.
There are no third-party image or font files in the bundle; fonts come from Google Fonts.

**Map data and attribution** (keep the attribution on the map):

- 3D vector tiles — OpenFreeMap (`tiles.openfreemap.org`), no key, © OpenMapTiles / OpenStreetMap
- Flat 2D map — **bring your own raster key**. The prototype supports MapTiler, Stadia Maps and
  Thunderforest, and deliberately does **not** use `tile.openstreetmap.org` (volunteer-run, forbids
  this use) or `basemaps.cartocdn.com` (watermarks the tiles).
- Leaflet 1.9.4 and MapLibre GL 4.7.1 are loaded from CDN. If either fails, the site still works.

---

## Files

All paths are relative to this handoff folder.

| File | What it holds |
|---|---|
| `index.html` | The page: top bar, three screens, script order |
| `css/tokens.css` | Base design-system tokens: colour, type, spacing, radius, shadow, motion |
| `css/app.css` | All layout and component CSS. **The pin styles are the important part.** Contains the theme blocks, the `.pin*` system, and the map-marker styles |
| `js/pins.js` | **The shared pin builder.** `htmlFor` (markup), `SIZE` (sizes), `leafletIcon`, `make`, `declutter`. Start here |
| `js/mapview.js` | Screen 1. Leaflet map, layers, pin construction, `settle()` label thinning |
| `js/view3d.js` | The keyless 3D vector map, its own pin draw, and the basemap contrast pass |
| `js/situation.js` | Screen 2. List + report + case map, including the case map's pin draw and cordon rings |
| `js/person.js` | Person profile, the identity search dialog, add-a-picture flow |
| `js/rules.js` | **The shared rule layer.** Serious-case rule, score caps, best-image rule, movement pair, position lerp |
| `js/draw.js` | Drawing tools and the shared annotations list; GeoJSON import/export |
| `js/projection.js` | The projected-position marker and its self-update tick |
| `js/store.js` | Demo data layer — **replace** |
| `js/util.js` | DOM, time, icon (inline SVG) and storage helpers |
| `js/ui.js` | Panels, dialogs, toasts, theme, settings |
| `js/app.js` | Boot, screen switching, keyboard, side-panel rendering |
| `js/live.js` | Demo clock that fabricates traffic — **do not port as-is** |
| `js/dashboard.js`, `js/cams.js`, `js/basemap.js`, `js/site-config.js` | Dashboard, camera feeds, raster basemap, optional key config |
| `data/seed-base.js`, `data/seed-ops.js` | Invented seed data |

### Suggested reading order

1. `js/pins.js` — the pin, and why it is one element
2. `css/app.css`, search `.pin-dot` → `.pin-side-left` — the geometry and offset
3. `js/mapview.js`, `settle()` — label thinning
4. `js/rules.js` — the rules every screen must agree on
5. `js/person.js`, `identify()` — the identity flow and its caps

---

## Open Items

Two things were explicitly **not** finished, and should not be assumed to exist:

1. **Identity search is single-pass.** It ranks all candidates for a chosen probe in one scan. The
   requested behaviour — walking candidates one at a time, digging out full details, and stopping
   once a high-confidence match is found — was **not** confirmed or built. Confirm the intended flow
   before implementing.
2. **The person-of-interest identification screen may exist in a newer design** than the one in this
   bundle. A screenshot was supplied showing labels (`CONFIDENCE CEILING`, `CANDIDATES RANKED`,
   `RE-SCAN`) that do **not** appear anywhere in this code. If that screen is the target, it must be
   provided before the identity flow is built.
