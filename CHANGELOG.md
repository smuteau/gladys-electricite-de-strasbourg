# Changelog

All notable changes to this integration are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versions follow
[Semantic Versioning](https://semver.org/). The Release workflow moves the
`Unreleased` section under the new version: never write a version heading by hand.

## [Unreleased]

## [0.3.3] - 2026-12-27

### Fixed

- Memory growth: while the alert of a new price grid is shown, the widget no longer creates a new date
  formatter each time it is refreshed.

## [0.3.2] - 2026-12-23

### Security

- Development tools: `cross-spawn` moves to 7.1.2, which fixes its command injections on Windows
  (CVE-2026-137199). It is not part of the image: nothing changes in the integration itself.

## [0.3.1] - 2026-12-16

### Fixed

- The docs say to end the green-offer contract the day before its yearly renewal: Gladys refuses two
  contracts that overlap on the same meter.

## [0.3.0] - 2026-12-16

### Added

- The EJP option of the ÉS regulated tariff (« ÉS Tarif réglementé – EJP »): the mobile peak price from
  7:00 to 1:00 the next day on the EJP days, normal hours otherwise, prices pre-filled with the grid of
  1 August 2026.
- The EJP days of ÉS, read from ejp.es.fr (only while an EJP contract exists) and published to the new
  `es-ejp-days` calendar, history included from the start of the contract.
- The « Déclarer un jour EJP » scene action, for the EJP signal of the meter: the declared day wins over
  ejp.es.fr. The configuration can turn ejp.es.fr off.
- The « Jour EJP annoncé » scene trigger, when ejp.es.fr announces an EJP day.
- The « Option EJP ÉS » dashboard widget: the current period and price of the EJP contract, today and
  tomorrow as read back from the `es-ejp-days` calendar of Gladys, the EJP and normal days left in the
  season, and a message once the 22 EJP days are over.
- « EJP » on the cover image.
- A daily check of the ÉS price grid of the EJP option (only while an EJP contract exists): a new grid
  shows on the widget, with a link to it and a « C'est fait » button, and fires the new « Nouvelle grille
  tarifaire ÉS » scene trigger once.

### Changed

- The integration now reads ejp.es.fr for the EJP option: the store shows it as « Cloud ».

## [0.2.1] - 2026-12-07

### Changed

- The Gladys integration SDK goes from 0.16.0 to 0.16.1.
- Development dependencies are up to date: `date-holidays` 4.0.0 (used only by the tests that check the
  public holidays), `eslint` 10.16.0, `eslint-config-prettier` 10.1.9 and `globals` 17.15.0.

Nothing else changes: same contract templates, same prices and same `holidays-fr` calendar.

## [0.2.0] - 2026-11-18

### Changed

- German texts use the formal "Sie" instead of "du", like the French and Spanish ones: the names,
  descriptions and fields of the contract templates, the configuration page and the German
  documentation.

Nothing else changes: same template keys, same prices and same `holidays-fr` calendar, so the contracts
already created keep working as they are.

## [0.1.0] - 2026-11-15

### Added

- Eight contract templates for the Gladys energy monitoring: the ÉS green fixed-price offer and its 100 %
  regional variant, each with the Base, Heures Creuses, Week-end and Week-end + Heures Creuses options.
- French national public holidays published to the `holidays-fr` calendar for the Week-end options.
- User documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.3.3...HEAD
[0.3.3]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/smuteau/gladys-electricite-de-strasbourg/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/smuteau/gladys-electricite-de-strasbourg/releases/tag/v0.1.0
