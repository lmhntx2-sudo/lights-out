// Real Grand Prix weekends. On these days the daily season points at the round
// its calendar shares with the race the world is watching. Words only: nothing
// here changes how a season plays, and a wrong date costs a line of text.
//
// Dates are Hong Kong days, like the daily season itself, Friday to Sunday.
// Add the next season's weekends here when its calendar is confirmed.
import { CALENDARS } from './tracks.js';

export const WEEKENDS = [
  { from: '2026-11-20', to: '2026-11-22', track: 'vegas' },
  { from: '2026-11-27', to: '2026-11-29', track: 'qatar' },
  { from: '2026-12-04', to: '2026-12-06', track: 'abudhabi' },
  // 2027, from the calendar F1 published on 16 Sep 2026 (checked 22 Nov 2026).
  // Left out: Bahrain (14 Mar) and Saudi Arabia (21 Mar), unsure because of the
  // Middle East situation, and Portugal and Turkey, which this game has no track for.
  // Las Vegas races on Saturday night, which is Sunday in Hong Kong. Spain is Madrid.
  { from: '2027-04-02', to: '2027-04-04', track: 'australia' },
  { from: '2027-04-09', to: '2027-04-11', track: 'japan' },
  { from: '2027-04-16', to: '2027-04-18', track: 'china' },
  { from: '2027-04-30', to: '2027-05-02', track: 'miami' },
  { from: '2027-05-21', to: '2027-05-23', track: 'canada' },
  { from: '2027-06-04', to: '2027-06-06', track: 'monaco' },
  { from: '2027-07-02', to: '2027-07-04', track: 'britain' },
  { from: '2027-07-09', to: '2027-07-11', track: 'austria' },
  { from: '2027-07-23', to: '2027-07-25', track: 'belgium' },
  { from: '2027-07-30', to: '2027-08-01', track: 'hungary' },
  { from: '2027-09-03', to: '2027-09-05', track: 'italy' },
  { from: '2027-09-10', to: '2027-09-12', track: 'madrid' },
  { from: '2027-09-24', to: '2027-09-26', track: 'baku' },
  { from: '2027-10-08', to: '2027-10-10', track: 'singapore' },
  { from: '2027-10-22', to: '2027-10-24', track: 'usa' },
  { from: '2027-10-29', to: '2027-10-31', track: 'mexico' },
  { from: '2027-11-05', to: '2027-11-07', track: 'brazil' },
  { from: '2027-11-19', to: '2027-11-21', track: 'vegas' },
  { from: '2027-12-03', to: '2027-12-05', track: 'qatar' },
  { from: '2027-12-10', to: '2027-12-12', track: 'abudhabi' },
];

// The weekend a day falls in, with the round of the Formula 1 calendar it matches (from 0).
export function raceWeekend(date) {
  const w = typeof date === 'string' ? WEEKENDS.find((x) => date >= x.from && date <= x.to) : null;
  const round = w ? CALENDARS.F1.indexOf(w.track) : -1;
  return round < 0 ? null : { track: w.track, round };
}
