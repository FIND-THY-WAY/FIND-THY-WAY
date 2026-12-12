# Mate — Accra Trotro Navigator: Audit & Implementation Plan

_Date: 2026-12-12_

## 1. Audit of the existing project

| Area | Finding |
|---|---|
| Code | **None.** `FIND YOUR WAY/` was empty. No other copy was found on the machine. |
| Design | 6 high-fidelity mockups exported as PNG (`design/01…06`): Home (map + search), Smart search, Route options, Step-by-step journey, Report a change, Live ride (dark). Product name: **Mate**. |
| Framework / backend / DB / maps | Not chosen yet. The stack below was agreed with the product owner. |
| Animation tooling | None yet. Tools chosen to match the stack (§4). |

**What already exists and must be kept: the design language.**
- Mobile-first. Floating search pill over a full-bleed map. A bottom sheet for content.
- Palette: bright green CTA, deep teal for "selected" and navigation, trotro yellow for boarding, amber "Unverified" pills.
- Local-first vocabulary: "Circle", "37", "Say 'Bus stop!'", "Listen for the mate calling…".
- Honesty: `Unverified` badges and "Last checked [date]" are first-class UI.
- Language chips: English / Twi / Ga / Ewe.

**Problems in the mockups to fix in implementation**
- Placeholders (`[fare]`, `[n] min`, `[date]`) need real values **or designed empty states** ("Fare not known yet — add it").
- The search input overflows its container. Route chips wrap and leave an orphaned walking chip.
- The dark ride screen switches to an orange accent. We use one brand accent across both themes.
- The report form shows `GH₵ 0.00` like a real value and lets you submit before entering a fare.
- The meaning of the sparkle button on the live ride screen is unclear. It becomes a labelled "Alert me" control.

## 2. Agreed stack

| Layer | Choice | Why |
|---|---|---|
| App | **Expo SDK 58 + Expo Router**, TypeScript, React Compiler | Native Android/iOS app. The web target is used for dev and testing and for the verifier console. |
| Motion | **Reanimated 4** (CSS transitions, layout animations, shared values) + **Gesture Handler 3** + `expo-haptics` | Already part of SDK 58. Runs on the UI thread, which suits modest Android devices. No extra motion dependency. |
| Map | **MapLibre**: `@maplibre/maplibre-react-native` v11 on native, `maplibre-gl` on web, behind one `MateMap` interface (`.native.tsx` / `.web.tsx`) | No API key or billing. OpenFreeMap vector tiles, restyled for light and dark themes. |
| API | **Node 24 + Fastify**, TypeScript run directly by Node (type stripping, no build step) | Small, fast, easy to deploy. |
| DB | **SQLite through the built-in `node:sqlite`** | No native driver. A single file. The schema is portable to Postgres/PostGIS later. |

The native map needs a **development build** (`npx expo run:android` or `eas build --profile development`). Expo Go cannot load MapLibre native.

## 3. Data model: a dedicated, verifiable trotro network

Road routing is **never** used as trotro connectivity. The network is its own graph:

- `places`: landmarks, neighbourhoods, markets, hospitals and stations that people search for, plus `place_aliases` (`alias`, `lang`, `kind` = official | local | abbreviation | misspelling). A destination resolves to a place. A place has nearby **stops**.
- `stops`: physical boarding and alighting points (`terminal` | `roadside`), with boarding instructions ("Bay 4, under the footbridge").
- `routes`: one directed trotro line. It has `inscription` (what is written or shown on the vehicle), `mate_call` (what the mate shouts) and an ordered `route_stops` list with `can_board` / `can_alight`.
- `fares`: **history-preserving**. Each row is an observation (`min`, `max`, `observed_at`, `source`, `status`). The "current fare" is the latest verified observation and is never overwritten.
- `transfer_links`: explicit walking links between stops (e.g. Circle lower → Circle upper). Proximity-based walking links are **computed and flagged as estimated**.
- `submissions`: community reports (`new_route`, `destination_change`, `fare_update`, `route_unavailable`, `still_running`, `boarding_point_moved`). Status: `pending → under_review → verified | rejected`.
- `verifications` and `change_log`: every accepted change records the old value, new value, submission, verifier and time. Nothing is silently overwritten.
- Every network row carries `data_source` (`dev_fixture` | `field_survey` | `community` | `operator`) and `verification_status` (`unverified` | `community_confirmed` | `verified`) with `last_verified_at`.

**Honesty rules (enforced by the server, not only the UI)**
- With `MATE_DATA_MODE=production`, `dev_fixture` rows are **excluded** from search and routing.
- In development mode every journey built on fixture data carries `isDevFixture: true`, and the app shows a "Sample data — not real trotro info" banner.
- Unknown fares are `null`, never 0. Totals report "partial" when any leg's fare is unknown.
- When no journey exists, the planner returns a **reason** (`no_stops_near_origin`, `no_stops_near_destination`, `no_connection`), and the UI explains it and offers to report a route.

**Seed dataset.** Place coordinates for well-known Accra landmarks are approximate (`coord_precision = 'approximate'`). Every route, stop sequence and fare in the seed is a **development fixture**, labelled as such. We do not have field-verified trotro data, so none of it is presented as real. Replacing the fixtures with surveyed data is an operational task, not a code task.

## 4. Route engine

- **Access/egress:** walk from the origin coordinate to stops within 1.2 km, and from stops to the destination within 1.2 km. Distance is haversine × 1.3 detour factor at 4.8 km/h. Labelled as estimated walking.
- **Search:** multi-criteria, round-based (McRAPTOR-style, no timetables). Round *k* allows *k* trotro legs (max 3). Labels at stops carry `time`, `walk`, `fareMin`/`fareMax`, `legs` and `uncertainty`. Pareto dominance prunes them.
- **Time model:** in-vehicle time = path distance ÷ 18 km/h, plus a per-leg **wait/fill estimate** (8 min, a configurable "trotros leave when full" allowance), plus a 3-minute transfer penalty. All presented as `~` estimates.
- **Output:** deduplicated journeys. Badges (`fastest`, `fewest_transfers`, `cheapest`, `least_walking`) are assigned **only when they truly distinguish an option**. `cheapest` is only assigned when every leg has a known fare.
- Each journey carries a reliability summary: the worst verification status across legs and the oldest `last_verified_at`.

## 5. Motion strategy (Emil Kowalski / animate-expo rules)

| Moment | Frequency gate | Tool | Spec |
|---|---|---|---|
| Press feedback on every pressable | tens/day | Reanimated CSS transition | scale 0.97, 120 ms, `cubic-bezier(.23,1,.32,1)` |
| Tab switch | 100+/day | **none** | Tabs never slide. The active pill moves with ease-in-out 220 ms. |
| Search: pill → focused field | occasional | Reanimated layout/CSS | ease-out 220 ms. Results stagger 40 ms, FadeInDown 250 ms. |
| Journey cards entrance / select | occasional | `entering` (non-virtualised) + `LinearTransition` | 250 ms ease-out. Selected state: border and colour 180 ms. |
| Journey detail sheet | occasional | Gesture.Pan + shared value + spring | `{duration:300,dampingRatio:.8,velocity}`. Snap points; velocity-projected release. |
| Route line draw on select | occasional, explanatory | map `line-gradient` progress | ~700 ms ease-out, camera `fitBounds` 600 ms |
| Markers drop in | occasional | Reanimated keyframe | scale 0.9 → 1 + opacity, 200 ms, staggered |
| Step progression (active trip) | occasional | layout animations + colour transition | completed step collapses; current step expands |
| Report success | rare | delight budget | check draw + success haptic |
| User location | continuous | CSS keyframe pulse | slow 2 s loop. Paused under reduced motion. |

Reduced motion keeps opacity and colour changes, drops translation, scale and the line draw, and makes the camera jump instead of animating.

## 6. Information architecture

Tabs (custom bar, center search action): **Plan** · **Explore** · (Search) · **Community** · **Saved**.
Stack screens: `search`, `journeys` (options + detail), `trip` (active journey), `stop/[id]` (sheet), `report`, `submission/[id]`, `settings` (theme, language, data mode), `verify` (verifier console, token-gated).

## 7. Phases

1. **Foundation.** Repo layout, API + SQLite schema + seed + route engine + tests.
2. **App shell.** Theme (light/dark), fonts, i18n, API client, offline cache, tab bar, `MateMap` (web + native).
3. **Plan flow.** Location → search (aliases, languages) → journey options → detail → map interactions.
4. **Active trip.** Step progression, GPS proximity alerts, manual "I've boarded / got off", haptics.
5. **Community.** Report forms with validation, my submissions + statuses, confirm "still running", verifier console that applies changes with history.
6. **Polish and QA.** Empty, error and offline states, reduced motion, contrast, 360 px viewport, Playwright screenshots in both themes.
