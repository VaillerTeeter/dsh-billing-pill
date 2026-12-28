/**
 * Chinese statutory holiday dates (full-day off-peak on DeepSeek). Weekends
 * are detected separately, including adjusted weekend workdays, so only the
 * official holiday periods are listed here.
 *
 * Sources: State Council notices for 2026 (国办发明电〔2025〕7号) and 2027
 * (国办发明电〔2026〕10号); dates below follow the published holiday periods.
 * 2027 Spring Festival starts Friday 2027-02-05 per the notice's correction.
 * @param {string} start - First calendar date of the range in `YYYY-MM-DD` form.
 * @param {string} end - Last calendar date of the range in `YYYY-MM-DD` form, inclusive.
 * @returns {string[]} Every ISO calendar date from `start` through `end`.
 */
function dateRange(start, end) {
  const dates = [];
  let time = Date.parse(`${start}T00:00:00Z`);
  const last = Date.parse(`${end}T00:00:00Z`);
  while (time <= last) {
    dates.push(new Date(time).toISOString().slice(0, 10));
    time += 24 * 60 * 60 * 1000;
  }
  return dates;
}

const HOLIDAY_RANGES = Object.freeze([
  // 2026
  ['2026-01-01', '2026-01-03'],
  ['2026-02-15', '2026-02-23'],
  ['2026-04-04', '2026-04-06'],
  ['2026-05-01', '2026-05-05'],
  ['2026-06-19', '2026-06-21'],
  ['2026-09-25', '2026-09-27'],
  ['2026-10-01', '2026-10-07'],
  // 2027
  ['2027-01-01', '2027-01-03'],
  ['2027-02-05', '2027-02-13'],
  ['2027-04-03', '2027-04-05'],
  ['2027-05-01', '2027-05-05'],
  ['2027-06-09', '2027-06-09'],
  ['2027-09-15', '2027-09-15'],
  ['2027-10-01', '2027-10-07'],
]);

const CN_HOLIDAYS = new Set(HOLIDAY_RANGES.flatMap(([start, end]) => dateRange(start, end)));

/**
 * Classify one attempt start into DeepSeek's billing period.
 *
 * Rule (official pricing page, 2026-12-23): Beijing time Monday–Friday
 * excluding Chinese statutory holidays, 09:00–12:00 and 14:00–18:00 are peak;
 * every other time is off-peak, including weekends and Chinese statutory
 * holidays in full. Off-peak is half the peak price.
 * @param {number} timeMs epoch milliseconds of the request/attempt start.
 * @returns {'peak' | 'off'} billing period.
 */
export function billingPeriodAt(timeMs) {
  if (!Number.isFinite(timeMs)) {
    return 'off';
  }
  // Asia/Shanghai is UTC+8 with no DST.
  const shanghai = new Date(timeMs + 8 * 60 * 60 * 1000);
  const day = shanghai.getUTCDay();
  if (day === 0 || day === 6) {
    return 'off';
  }
  const date = shanghai.toISOString().slice(0, 10);
  if (CN_HOLIDAYS.has(date)) {
    return 'off';
  }
  const minutes = shanghai.getUTCHours() * 60 + shanghai.getUTCMinutes();
  const peak =
    (minutes >= 9 * 60 && minutes < 12 * 60) || (minutes >= 14 * 60 && minutes < 18 * 60);
  return peak ? 'peak' : 'off';
}

export const calendarApi = Object.fromEntries([
  ['CN_HOLIDAYS', CN_HOLIDAYS],
  ['HOLIDAY_RANGES', HOLIDAY_RANGES],
  ['billingPeriodAt', billingPeriodAt],
]);
