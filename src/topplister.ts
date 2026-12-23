import type { Konfig, Plassert, Toppliste, Tur } from './typer.ts';
import { toppfartFeil } from './turer.ts';

export const rund = (x: number, d = 0) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };
export const sum = <T>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
export function grupper<T>(l: T[], f: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of l) { const n = f(x); const g = m.get(n); if (g) g.push(x); else m.set(n, [x]); }
  return m;
}
type Rad = Omit<Plassert, 'plass'> & { navn: string; verdi: number };

/** Lik verdi slik den vises gir delt plass: 1, 1, 3. */
export function ranger(rader: Rad[], desimaler: number, n = 5): Toppliste {
  const s = rader.filter(r => Number.isFinite(r.verdi) && r.verdi > 0).map(r => ({ ...r, verdi: rund(r.verdi, desimaler) }))
    .sort((a, b) => b.verdi - a.verdi || a.navn.localeCompare(b.navn, 'nb'));
  const alle: Plassert[] = s.map(r => ({ ...r, plass: 1 + s.findIndex(x => x.verdi === r.verdi) } as Plassert));
  const vist = alle.slice(0, n), siste = vist.at(-1)?.plass;
  return { rader: vist, utelatt: alle.slice(n).filter(r => r.plass === siste).length };
}

/** De fire prisene: alle underlag og private turer teller, men ikke pendling. */
export const pristurer = (turer: Tur[], k: Konfig['priser']) => turer.filter(t => !(k.utelatPendling && t.a.commute));

const harWatt = (t: Tur) => !!t.a.device_watts && (t.a.average_watts ?? 0) > 0;
/** Høyeste makswatt som henger sammen med rytterens andre turer. En topp langt over de fem neste er en feilmåling. */
export function maaltMaks(turer: Tur[], k: Konfig['watt']): { beste: Tur | null; feil: Tur[] } {
  const w = (t: Tur) => t.a.max_watts ?? 0, l = turer.filter(t => harWatt(t) && w(t) > 0).sort((a, b) => w(b) - w(a)), feil: Tur[] = [];
  for (;;) {
    const neste = l.slice(1, 6);
    if (!l.length || !(w(l[0]) >= k.maksWatt || neste.length === 5 && w(l[0]) > k.maksSprang * w(neste[2]))) return { beste: l[0] ?? null, feil };
    feil.push(l.shift()!);
  }
}

export function lagTopplister(turer: Tur[], k: Konfig) {
  const per = [...grupper(turer, t => t.p).values()];
  const lag = (f: (t: Tur[]) => number | null, d: number, n = 5, ekstra?: (t: Tur[]) => Record<string, number>) =>
    ranger(per.flatMap(t => { const v = f(t); return v === null ? [] : [{ navn: t[0].navn, verdi: v, ...ekstra?.(t) }]; }), d, n);
  const pris: typeof lag = (f, d, n) => lag(t => { const p = pristurer(t, k.priser); return p.length ? f(p) : null; }, d, n);
  const raske = (t: Tur[]) => t.filter(x => x.km > k.raskest.minKm && x.a.moving_time > 0 && !k.raskest.utelatTyper.includes(x.a.sport_type));
  const fart = (t: Tur[]) => sum(t, x => x.a.distance) / sum(t, x => x.a.moving_time) * 3.6;
  const medWatt = (t: Tur[]) => t.filter(harWatt);
  const maks = (l: number[]) => l.length ? Math.max(...l) : null;
  const alleRaske = raske(turer);
  return {
    klubbfart: alleRaske.length ? rund(fart(alleRaske), 1) : 0,
    lister: {
      lengst: lag(t => sum(t, x => x.km), 0),
      klatring: lag(t => sum(t, x => x.hm), 0),
      raskest: lag(t => { const r = raske(t); return r.length >= k.raskest.minTurer ? fart(r) : null; }, 1, 5, t => ({ turer: raske(t).length })),
      toppfart: lag(t => maks(t.filter(x => !toppfartFeil(x.a, k.gps)).map(x => x.a.max_speed * 3.6)), 1, 3),
      flestTurer: pris(t => t.length, 0, 3),
      lengsteTur: pris(t => maks(t.map(x => x.km)), 1, 3),
      snittdistanse: pris(t => t.length >= k.snitt.minTurer ? sum(t, x => x.km) / t.length : null, 1, 3),
      fjellgeit: pris(t => t.length >= k.snitt.minTurer ? sum(t, x => x.hm) / sum(t, x => x.km) : null, 1, 3),
      snittwatt: lag(t => { const w = medWatt(t); return w.length >= k.watt.minTurer ? sum(w, x => x.a.average_watts! * x.a.moving_time) / sum(w, x => x.a.moving_time) : null; }, 0),
      makswatt: lag(t => maaltMaks(t, k.watt).beste?.a.max_watts ?? null, 0, 3),
      private: lag(t => t.filter(x => x.privat).length, 0, 5, t => ({ andel: rund(100 * t.filter(x => x.privat).length / t.length), km: rund(sum(t.filter(x => x.privat), x => x.km)) })),
    },
  };
}
