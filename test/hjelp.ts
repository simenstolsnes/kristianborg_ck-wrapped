import type { Aktivitet, Konfig, Tur } from '../src/typer.ts';
import konfigFil from '../konfig.json';
export const konfig = konfigFil as Konfig;
let id = 1;
export function akt(e: Partial<Aktivitet> = {}): Aktivitet {
  return { id: id++, name: 'x', distance: 40000, moving_time: 5400, elapsed_time: 5400, total_elevation_gain: 400, type: 'Ride', sport_type: 'Ride',
    start_date: '2026-06-10T15:00:00Z', start_date_local: '2026-06-10T17:00:00Z', start_latlng: [60.39, 5.32], map: { summary_polyline: 'abc' },
    kudos_count: 10, comment_count: 0, athlete_count: 1, total_photo_count: 0, max_speed: 14, average_speed: 7, ...e };
}
export function tur(p: string, e: Partial<Aktivitet> = {}): Tur {
  const a = akt(e), dag = a.start_date_local.slice(0, 10);
  return { p, navn: p, a, dag, km: a.distance / 1000, hm: a.total_elevation_gain, mnd: +dag.slice(5, 7), time: +a.start_date_local.slice(11, 13), privat: !!a.private };
}
