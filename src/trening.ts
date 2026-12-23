import type { Aktivitet, Historikk, Konfig, Medlemmer, RaaMedlem, Wrapped } from './typer.ts';
import { erDublett } from './turer.ts';

/** Sekunder per idrett og dag. */
export type Tid = Record<string, Record<string, number>>;
const GRUPPER: Record<string, string[]> = {
  'Sykling': ['SykkelUte', 'SykkelInne'], 'Løping': ['Run', 'TrailRun', 'VirtualRun'], 'Styrke': ['WeightTraining', 'Crossfit', 'Workout', 'HighIntensityIntervalTraining'],
  'Ski': ['NordicSki', 'BackcountrySki', 'AlpineSki', 'RollerSki', 'Snowboard', 'Snowshoe'], 'Gåtur og fjelltur': ['Walk', 'Hike'], 'Svømming': ['Swim'], 'Roing og padling': ['Rowing', 'VirtualRow', 'Kayaking', 'Canoeing', 'StandUpPaddling'],
  'Ballspill': ['Soccer', 'Football', 'Tennis', 'Badminton', 'Padel', 'Squash', 'TableTennis', 'Pickleball', 'Racquetball', 'Golf', 'Basketball', 'Volleyball'], 'Klatring': ['RockClimbing'], 'Yoga': ['Yoga', 'Pilates'],
};
const GRUPPE = new Map(Object.entries(GRUPPER).flatMap(([g, l]) => l.map(t => [t, g] as const))), SYKKEL = ['Sykling'], DOGN = 86_400;

/** Sykling deles i ute og inne med samme regel som ellers. Elsykkel er ikke med noe sted. */
export function idrett(a: Aktivitet, k: Konfig): string | null {
  if (/^E.*BikeRide$/.test(a.sport_type)) return null;
  if (a.sport_type === 'VirtualRide') return 'SykkelInne';
  if (k.typer.includes(a.sport_type)) return a.trainer || !a.map?.summary_polyline && !(a.total_elevation_gain > 0) ? 'SykkelInne' : 'SykkelUte';
  return a.sport_type;
}
/** All trening i ett år, uten dubletter. Lengste kopi beholdes. */
export function treningstid(aktiviteter: Aktivitet[], aar: number, k: Konfig): Tid {
  const ut: Tid = {}, tatt: Aktivitet[] = [];
  for (const a of [...aktiviteter].sort((x, y) => y.moving_time - x.moving_time || x.id - y.id)) {
    const s = idrett(a, k), dag = a.start_date_local.slice(0, 10);
    if (!s || +dag.slice(0, 4) !== aar || !(a.moving_time > 0) || a.moving_time > DOGN || tatt.some(b => b.id === a.id || erDublett(a, b, k.dubletter))) continue;
    tatt.push(a); (ut[s] ??= {})[dag] = (ut[s][dag] ?? 0) + a.moving_time;
  }
  return ut;
}

/** Timer per idrett i år mot i fjor, begge til samme dato (MM-DD). */
export function lagTrening(raa: RaaMedlem[], historikk: Historikk[], medlemmer: Medlemmer, k: Konfig, til: string): Wrapped['trening'] {
  const med = raa.filter(r => medlemmer[r.prefiks]?.med), h = new Map(historikk.map(x => [x.prefiks, x.tid]));
  if (!med.length || med.some(r => !h.get(r.prefiks))) return null;
  const samle = (t: Tid) => { const g = new Map<string, number>(); for (const [s, d] of Object.entries(t)) { const n = GRUPPE.get(s) ?? 'Annet'; for (const [dag, sek] of Object.entries(d)) if (dag.slice(5) <= til) g.set(n, (g.get(n) ?? 0) + sek / 3600); } return g; };
  const per = med.map(r => ({ foer: samle(h.get(r.prefiks)!), naa: samle(treningstid(r.aktiviteter, k.aar, k)) }));
  const sum = (f: 'foer' | 'naa', n: string) => per.reduce((s, p) => s + (p[f].get(n) ?? 0), 0);
  const alle = [...new Set(per.flatMap(p => [...p.foer.keys(), ...p.naa.keys()]))].map(navn => ({ navn, foer: sum('foer', navn), naa: sum('naa', navn) })), storst = (a: { foer: number; naa: number }) => Math.max(a.foer, a.naa);
  const total = { foer: alle.reduce((s, a) => s + a.foer, 0), naa: alle.reduce((s, a) => s + a.naa, 0) };
  if (!total.foer) return null;
  // Sykling først, så de seks største. Resten blir Annet.
  const sykkel = SYKKEL.flatMap(n => alle.filter(a => a.navn === n)), andre = alle.filter(a => !SYKKEL.includes(a.navn) && a.navn !== 'Annet').sort((a, b) => storst(b) - storst(a));
  const rest = [...andre.slice(6), ...alle.filter(a => a.navn === 'Annet')], vist = [...sykkel, ...andre.slice(0, 6)];
  if (rest.length) vist.push({ navn: 'Annet', foer: rest.reduce((s, a) => s + a.foer, 0), naa: rest.reduce((s, a) => s + a.naa, 0) });
  // Byttet folk idrett? Det må ses hos dem som faktisk syklet mindre, ikke i klubben samlet.
  const endring = per.map(p => { const d = (bare: boolean) => [...new Set([...p.foer.keys(), ...p.naa.keys()])].filter(n => SYKKEL.includes(n) === bare).reduce((s, n) => s + (p.naa.get(n) ?? 0) - (p.foer.get(n) ?? 0), 0); return { sykkel: d(true), annet: d(false) }; }).filter(e => e.sykkel < 0);
  return {
    til, foer: Math.round(total.foer), naa: Math.round(total.naa), idretter: vist.map(a => ({ navn: a.navn, foer: Math.round(a.foer), naa: Math.round(a.naa) })).filter(a => a.foer || a.naa),
    bytte: { ryttere: endring.length, tapt: Math.round(-endring.reduce((s, e) => s + e.sykkel, 0)), annet: Math.round(endring.reduce((s, e) => s + e.annet, 0)) },
  };
}
