// -----------------------------------------------------------------------------
// The « Option EJP ÉS » dashboard widget: the period and the price in force,
// today and tomorrow, the EJP and normal days left in the season, and the
// alert of a new ÉS price grid (src/grid.js). The content is built from what
// the integration already holds: the EJP days (src/ejp.js) and the contracts
// read every 10 minutes. No network call when a dashboard shows it.
//
// Gladys renders it with its generic widget vocabulary, in its own order:
// caption, tiles, body text, status rows, buttons. Numbers sent as numbers are
// rounded to 2 decimals by Gladys: the price goes as a text, 5 decimals kept.
// -----------------------------------------------------------------------------

import {
  EJP_CALENDAR,
  EJP_PEAK_HOURS,
  EJP_TEMPLATE_KEY,
  EJP_VALUE,
  NORMAL_VALUE,
} from './templates.js';
import { SEASON_DAYS, seasonOf } from './ejp.js';
import { GRID_DONE_ACTION } from './grid.js';
import { addDays, DAY_MS, localParts, localToUtc, parseTime } from './time.js';

export const WIDGET_KEY = 'ejp';
const TTL_MIN_SECONDS = 10;
const TTL_MAX_SECONDS = 3600;
// While the next day is awaited (from 16:00 in the season), every 10 minutes.
const AWAITED_TTL_SECONDS = 600;
const PEAK_START = parseTime(EJP_PEAK_HOURS[0][0]);
const PEAK_END = parseTime(EJP_PEAK_HOURS[0][1]);
const ANNOUNCE_FROM = 16 * 60;
// The content changes at these minutes of the day: end and start of the
// peak, the next day published, a new day.
const BOUNDARIES = [PEAK_END, PEAK_START, ANNOUNCE_FROM, 24 * 60];

// The EJP texts exist in English and French for now (EJP_LANGUAGES).
const pick = (language, texts) => texts[language] ?? texts.en;

const T = {
  loading: { en: 'Reading the contracts…', fr: 'Lecture des contrats…' },
  noContract: { en: 'No EJP contract', fr: 'Aucun contrat EJP' },
  noContractBody: {
    en: 'Create a contract of the « ÉS Regulated tariff – EJP » template in Gladys: this widget then shows the period, the price and the EJP days.',
    fr: 'Créez un contrat du modèle « ÉS Tarif réglementé – EJP » dans Gladys : ce widget affichera la période, le prix et les jours EJP.',
  },
  season: {
    en: (from, to, count) => `Season ${from}-${to}: ${count} EJP days of ${SEASON_DAYS}`,
    fr: (from, to, count) => `Saison ${from}-${to} : ${count} jours EJP sur ${SEASON_DAYS}`,
  },
  offSeason: {
    en: 'Off season: the EJP days resume on 1 November.',
    fr: 'Hors saison : les jours EJP reprennent le 1er novembre.',
  },
  price: { en: 'Current price', fr: 'Prix actuel' },
  ejpLeft: { en: 'EJP days left', fr: 'Jours EJP restants' },
  normalLeft: { en: 'Normal days left', fr: 'Jours normaux restants' },
  now: { en: 'Now', fr: 'En ce moment' },
  peak: { en: 'Mobile peak until 1:00', fr: "Pointe mobile jusqu'à 1 h" },
  normalHours: { en: 'Normal hours', fr: 'Heures normales' },
  peakAt7: { en: 'Normal hours, peak at 7:00', fr: 'Heures normales, pointe à 7 h' },
  today: { en: 'Today', fr: "Aujourd'hui" },
  tomorrow: { en: 'Tomorrow', fr: 'Demain' },
  ejpDay: { en: 'EJP day', fr: 'Jour EJP' },
  normalDay: { en: 'Normal day', fr: 'Jour normal' },
  unknown: { en: 'Not known yet', fr: 'Pas encore connu' },
  grid: { en: 'ÉS prices', fr: 'Tarifs ÉS' },
  newGrid: {
    en: (date) => (date ? `New grid of ${date}` : 'New grid'),
    fr: (date) => (date ? `Nouvelle grille du ${date}` : 'Nouvelle grille'),
  },
  gridBody: {
    en: 'ÉS put a new price grid online. If the EJP prices change, create a new EJP contract in Gladys from the date of the change, with the new prices.',
    fr: 'ÉS a mis en ligne une nouvelle grille tarifaire. Si les prix EJP changent, créez un nouveau contrat EJP dans Gladys à la date du changement, avec les nouveaux prix.',
  },
  seeGrid: { en: 'See the grid', fr: 'Voir la grille' },
  done: { en: 'Done', fr: "C'est fait" },
};

/** The contract in force today: the latest started of the EJP contracts not ended. */
export function contractInForce(contracts, today) {
  return (
    contracts
      .filter((contract) => contract?.template_key === EJP_TEMPLATE_KEY)
      .filter((contract) => typeof contract.valid_from !== 'string' || contract.valid_from <= today)
      .filter((contract) => !contract.valid_to || contract.valid_to >= today)
      .sort((a, b) => String(b.valid_from ?? '').localeCompare(String(a.valid_from ?? '')))[0] ??
    null
  );
}

/**
 * The period in force: the mobile peak runs from 7:00 on an EJP day to 1:00
 * the day after.
 */
export function periodAt(minutes, todayValue, yesterdayValue) {
  if (minutes >= PEAK_START) {
    return todayValue === EJP_VALUE ? 'peak' : 'normal';
  }
  if (minutes < PEAK_END) {
    return yesterdayValue === EJP_VALUE ? 'peak' : 'normal';
  }
  return todayValue === EJP_VALUE ? 'peak-at-7' : 'normal';
}

function formatPrice(value, language) {
  try {
    return new Intl.NumberFormat(language, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 5,
    }).format(value);
  } catch {
    return String(value);
  }
}

function formatDate(date, language) {
  try {
    return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(`${date}T00:00:00Z`),
    );
  } catch {
    return date;
  }
}

/** Seconds until the content changes by itself, within the bounds Gladys accepts. */
function ttlOf(now, today, minutes, awaited) {
  const next = BOUNDARIES.find((boundary) => boundary > minutes) ?? 24 * 60;
  const at =
    next >= 24 * 60
      ? localToUtc(addDays(today, 1), 0, EJP_CALENDAR.timezone)
      : localToUtc(today, next, EJP_CALENDAR.timezone);
  let seconds = Math.ceil((at - now) / 1000) + 5;
  if (awaited) {
    seconds = Math.min(seconds, AWAITED_TTL_SECONDS);
  }
  return Math.min(TTL_MAX_SECONDS, Math.max(TTL_MIN_SECONDS, seconds));
}

const dayStatus = (value, language) => {
  if (value === EJP_VALUE) {
    return { value: pick(language, T.ejpDay), color: 'danger' };
  }
  if (value === NORMAL_VALUE) {
    return { value: pick(language, T.normalDay), color: 'success' };
  }
  return { value: pick(language, T.unknown), color: 'neutral' };
};

/**
 * The content of the widget.
 * @param {object} options
 * @param {number} options.now the clock
 * @param {string} [options.language] the language of the user
 * @param {boolean} options.ready false until the contracts are read once
 * @param {Array} options.contracts the contracts Gladys serves
 * @param {object} options.ejp the EJP days (EjpCalendar)
 * @param {object} options.grid the grid watch (GridWatch)
 */
export function buildEjpWidget({ now, language = 'en', ready, contracts, ejp, grid }) {
  if (!ready) {
    return {
      ttl_seconds: TTL_MIN_SECONDS,
      components: [{ type: 'text', variant: 'caption', text: pick(language, T.loading) }],
    };
  }
  const { date: today, minutes } = localParts(now, EJP_CALENDAR.timezone);
  const contract = contractInForce(contracts, today);
  if (!contract) {
    return {
      ttl_seconds: TTL_MAX_SECONDS,
      components: [
        { type: 'text', variant: 'caption', text: pick(language, T.noContract) },
        { type: 'text', variant: 'body', text: pick(language, T.noContractBody) },
      ],
    };
  }
  const tomorrow = addDays(today, 1);
  const todayValue = ejp.dayOf(today);
  const tomorrowValue = ejp.dayOf(tomorrow);
  const period = periodAt(minutes, todayValue, ejp.dayOf(addDays(today, -1)));
  const season = seasonOf(today);
  const components = [];

  // The caption: the season and its count.
  if (season) {
    const count = ejp.seasonCount(today);
    components.push({
      type: 'text',
      variant: 'caption',
      text: pick(language, T.season)(season.from.slice(0, 4), season.to.slice(0, 4), count),
    });
  } else {
    components.push({ type: 'text', variant: 'caption', text: pick(language, T.offSeason) });
  }

  // The tiles: the price in force, then the days left in the season.
  const price =
    period === 'peak' ? contract.inputs?.mobile_peak_price : contract.inputs?.normal_price;
  if (Number.isFinite(price)) {
    components.push({
      type: 'value',
      label: pick(language, T.price),
      value: formatPrice(price, language),
      unit: '€/kWh',
      ...(period === 'peak' ? { color: 'danger' } : {}),
    });
  }
  if (season) {
    const ejpLeft = Math.max(0, SEASON_DAYS - ejp.seasonCount(today));
    const daysLeft = Math.round((Date.parse(season.to) - Date.parse(today)) / DAY_MS);
    components.push(
      { type: 'value', label: pick(language, T.ejpLeft), value: ejpLeft, color: 'danger' },
      {
        type: 'value',
        label: pick(language, T.normalLeft),
        value: Math.max(0, daysLeft - ejpLeft),
        color: 'success',
      },
    );
  }

  // The new grid: a body text, a status row, the link and the button.
  const alert = grid.alert();
  if (alert) {
    components.push({ type: 'text', variant: 'body', text: pick(language, T.gridBody) });
  }

  const periodText = { peak: T.peak, normal: T.normalHours, 'peak-at-7': T.peakAt7 }[period];
  const items = [
    {
      label: pick(language, T.now),
      value: pick(language, periodText),
      color: period === 'peak' ? 'danger' : 'success',
    },
    { label: pick(language, T.today), ...dayStatus(todayValue, language) },
    { label: pick(language, T.tomorrow), ...dayStatus(tomorrowValue, language) },
  ];
  if (alert) {
    const date = alert.published_on ? formatDate(alert.published_on, language) : null;
    items.push({
      label: pick(language, T.grid),
      value: pick(language, T.newGrid)(date),
      color: 'warning',
    });
  }
  components.push({ type: 'status', items });

  if (alert) {
    components.push(
      {
        type: 'button',
        label: pick(language, T.seeGrid),
        icon: 'file-text',
        link: { url: alert.url },
      },
      {
        type: 'button',
        label: pick(language, T.done),
        icon: 'check',
        style: 'primary',
        action: { key: GRID_DONE_ACTION },
      },
    );
  }

  const awaited =
    Boolean(seasonOf(tomorrow)) && minutes >= ANNOUNCE_FROM && tomorrowValue === undefined;
  return { ttl_seconds: ttlOf(now, today, minutes, awaited), components };
}

/** The toast of the « C'est fait » button. */
export const DONE_MESSAGE = {
  en: 'The new grid is marked as done',
  fr: 'La nouvelle grille est notée comme traitée',
};
