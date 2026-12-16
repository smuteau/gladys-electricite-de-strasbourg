# CLAUDE.md

Project rules for coding assistants and human contributors.

## What this is

A Gladys Assistant **external integration** (Node 22+, ESM, no build step, one runtime dependency:
`@gladysassistant/integration-sdk`) for the electricity contracts of **ÉS (Électricité de Strasbourg)**.
Manifest `type: "provider"`: no device, no meter reading. It declares nine energy contract templates
(`energy_contracts`, `rules` mode) and feeds two tariff calendars: `holidays-fr` and `es-ejp-days`. The
Gladys core prices everything. The only network access is for the EJP option, and only while a contract
of the EJP template exists: ejp.es.fr for the EJP days, and once a day the Documentation page of
particuliers.es.fr plus a HEAD (ETag) of the EJP price grid, for a new grid. It also serves one dashboard
widget, « Option EJP ÉS »: yesterday, today and tomorrow read back from `es-ejp-days` in Gladys, the
rest from what it holds (no call to ÉS when a dashboard shows it).

## Commands

```bash
npm install
npm test                                  # node --test
node --test test/templates.test.js        # one file
npm run templates                         # rewrite the manifest energy_contracts field
npm run lint
npm run format:check                      # Prettier, Markdown included
npx github:GladysAssistant/integration-store .   # store admission checks
```

## Architecture

```
index.js                          SDK wiring only
src/app.js                        registers the handlers (connected)
src/templates.js                  the 9 templates, generated from the price grids
src/tariffs/offres-vertes.json    the grid in force of the green fixed-price offers
src/tariffs/ejp.json              the grid in force of the EJP option of the regulated tariff
src/holidays.js, src/calendar.js  French national holidays, published once each to holidays-fr
src/ejp.js                        EJP days: ejp.es.fr + the scene action, published to es-ejp-days,
                                  the « Jour EJP annoncé » trigger
src/grid.js                       the daily check of the ÉS EJP price grid, its widget alert and the
                                  « Nouvelle grille tarifaire ÉS » trigger
src/widget.js                     the « Option EJP ÉS » widget content
src/service.js                    reads the contracts and syncs the calendars every 10 minutes
src/store.js, src/failures.js     /data/state.json, ejp.json and grid.json, repeated failures logged once
scripts/templates.mjs             `npm run templates`
test/vendor/gladys-5.2.0/         unmodified pricing engine of Gladys, the tests price with it
```

## Rules

- **Template keys are forever** (`es-verte-prix-fixe-…`, `es-verte-regionale-…`, `es-ejp`): users'
  contracts store them. Same for input keys, the calendar keys (`holidays-fr`, `es-ejp-days`) and the
  scene keys (`ejp_day_announced`, `ejp_grid_published`, `declare_ejp_day` and their fields), the widget
  key (`ejp`) and its action key (`grid_done`).
- **The manifest `energy_contracts` field is generated**: change `src/templates.js` or `src/tariffs/`,
  then `npm run templates`. `test/templates.test.js` fails when they drift apart.
- **No Tarif Bleu here, on purpose** (maintainer's decision, 15/11/2026). The regulated tariff stays in
  the community catalogue (`GladysAssistant/energy-contracts`, `electricite-de-strasbourg`): it has one
  template per subscribed power, so it carries the history of prices AND subscriptions, which an
  integration template cannot (no per-power variant, 20 templates at most). Declaring it here too would
  list it twice in the wizard. A test fails if a template names Tarif Bleu or Tempo.
- **Except the EJP option** (maintainer's decision, 16/12/2026): it needs the EJP days of ÉS, which only
  a running integration can publish. One template, prices as inputs pre-filled with the grid in force,
  no price history (accepted). The EJP days: ejp.es.fr (an undocumented JSON API: a failure is logged
  once, the known days stay) and the « Déclarer un jour EJP » scene action for the meter's signal, which
  wins over ejp.es.fr. An EJP day runs 7:00 to 1:00: the calendar day starts at 07:00.
- **The grid shipped is the reference of the new-grid alert** (`src/tariffs/ejp.json`, `document`: the
  address, Last-Modified and ETag of the PDF when its prices were copied). When ÉS changes the grid, copy
  the new prices and update `document` from a HEAD of the file: the alert ends for everyone with the
  release. The kWh prices are the national scale of the CRE, the same as EDF's; the subscriptions differ
  by a few cents.
- **`transports: ["cloud"]`**, not both: with `local` too, Gladys adds its "prefer the local connection"
  toggle, meaningless here.
- **Prices are inputs**: the green offers are fixed for a year from each customer's signature, so there
  is no shared price history. The defaults are the grid in force, 6 kVA.
- **Manifest size**: the store indexer reads 100 KB. The manifest is indented with tabs and laid out by
  Prettier from a one-line JSON (about 50 KB); `test/manifest.test.js` guards 90 KB.
- **ÉS facts**: Week-end = Saturday 0:00 to Sunday 24:00 plus national holidays; Good Friday and
  26 December are weekdays. Off-peak hours are set per meter by Strasbourg Électricité Réseaux. The
  100 % regional option is the same grid plus a monthly amount.
- Texts exist in English, French, German and Spanish, `docs/{en,fr,de,es}.md` included (same sections,
  ending with the legal notice), always formal: "vous", "Sie", "usted" (maintainer's decision,
  18/11/2026, a test guards the German). Rule labels are French.
- **The cover shows the official ÉS logo**, at the maintainer's request: it belongs to ÉS, the legal
  notice of the docs and of the README says so. Keep both together.
- Versions belong to the Release workflow; every user-visible change adds a line under
  `## [Unreleased]` in `CHANGELOG.md`. The container rootfs is read-only: write only under `/data`.
