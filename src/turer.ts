import type { Aktivitet, Konfig, Medlemmer, RaaMedlem, Tur } from './typer.ts';

export interface Utvalg {
  turer: Tur[];
  kontroll: {
    raa: number; andreAktiviteter: number; elsykkel: number; utenforPeriode: number; innendorsMerket: number; innendorsAntatt: number;
    utenKartMenMedHoydemeter: number; dubletter: number; forRaske: { navn: string; dag: string; kmt: number }[];
    toppfartFjernet: { navn: string; dag: string; kmt: number; grunn: string }[];
  };
}

const harKart = (a: Aktivitet) => !!a.map?.summary_polyline;
export const startsted = (a: Aktivitet) => a.start_latlng?.length === 2 && (a.start_latlng[0] !== 0 || a.start_latlng[1] !== 0) ? a.start_latlng : null;

export function toppfartFeil(a: Aktivitet, g: Konfig['gps']): string | null {
  const kmt = a.max_speed * 3.6;
  if (kmt > g.maksToppfartKmt) return `over ${g.maksToppfartKmt} km/t`;
  if (kmt > g.flattToppfartKmt && a.total_elevation_gain < g.flattHoydemeter) return `over ${g.flattToppfartKmt} km/t på flat tur`;
  return null;
}

export function erDublett(a: Aktivitet, b: Aktivitet, k: Konfig['dubletter']): boolean {
  const naer = (x: number, y: number) => Math.abs(x - y) <= k.avvik * Math.max(x, y);
  return Math.abs(Date.parse(a.start_date) - Date.parse(b.start_date)) <= k.minutter * 60_000
    && naer(a.distance, b.distance) && naer(a.moving_time, b.moving_time);
}

/** Behold den rikeste kopien: kart, så wattmåler, så flest kudos. */
const rikhet = (a: Aktivitet) => (harKart(a) ? 1e7 : 0) + (a.device_watts ? 1e6 : 0) + a.kudos_count;

export function velgTurer(raa: RaaMedlem[], medlemmer: Medlemmer, k: Konfig): Utvalg {
  const kontroll: Utvalg['kontroll'] = {
    raa: 0, andreAktiviteter: 0, elsykkel: 0, utenforPeriode: 0, innendorsMerket: 0, innendorsAntatt: 0,
    utenKartMenMedHoydemeter: 0, dubletter: 0, forRaske: [], toppfartFjernet: [],
  };
  const turer: Tur[] = [];
  for (const r of raa) {
    const m = medlemmer[r.prefiks];
    if (!m?.med) continue; // Står du ikke på listen, er du ute av alt.
    const egne: Tur[] = [];
    const sett = new Set<number>();
    for (const a of [...r.aktiviteter].sort((x, y) => rikhet(y) - rikhet(x) || x.id - y.id)) {
      kontroll.raa++;
      if (a.sport_type === 'VirtualRide') { kontroll.innendorsMerket++; continue; }
      if (!k.typer.includes(a.sport_type)) { if (/^E.*BikeRide$/.test(a.sport_type)) kontroll.elsykkel++; else kontroll.andreAktiviteter++; continue; }
      const dag = a.start_date_local.slice(0, 10); // Lokal tid, selv om Strava skriver Z bak.
      if (dag < k.periode.fra || (k.periode.til && dag > k.periode.til)) { kontroll.utenforPeriode++; continue; }
      if (a.trainer) { kontroll.innendorsMerket++; continue; }
      if (!harKart(a) && !(a.total_elevation_gain > 0)) { kontroll.innendorsAntatt++; continue; }
      if (sett.has(a.id) || egne.some(t => erDublett(t.a, a, k.dubletter))) { kontroll.dubletter++; continue; }
      const kmt = a.moving_time > 0 ? a.distance / a.moving_time * 3.6 : 0;
      if (kmt > k.gps.maksSnittfartKmt) { kontroll.forRaske.push({ navn: m.navn, dag, kmt }); continue; }
      if (!harKart(a)) kontroll.utenKartMenMedHoydemeter++;
      const feil = toppfartFeil(a, k.gps);
      if (feil) kontroll.toppfartFjernet.push({ navn: m.navn, dag, kmt: a.max_speed * 3.6, grunn: feil });
      sett.add(a.id);
      egne.push({
        p: r.prefiks, navn: m.navn, a, dag, km: a.distance / 1000, hm: a.total_elevation_gain || 0,
        mnd: Number(dag.slice(5, 7)), time: Number(a.start_date_local.slice(11, 13)), privat: !!a.private,
      });
    }
    turer.push(...egne);
  }
  turer.sort((x, y) => x.a.start_date < y.a.start_date ? -1 : x.a.start_date > y.a.start_date ? 1 : x.a.id - y.a.id);
  return { turer, kontroll };
}
