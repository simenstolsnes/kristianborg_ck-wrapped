import type { Konfig, Tur } from './typer.ts';
import { startsted } from './turer.ts';
import { avstandKm } from './tid.ts';

export interface Gruppe { turer: Tur[]; bekreftet: boolean }
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Samler turer fra ulike medlemmer som startet samtidig, på samme sted og var omtrent like lange. */
export function finnFellesturer(turer: Tur[], k: Konfig['fellestur']): Gruppe[] {
  const l = turer.filter(t => startsted(t.a)).sort((a, b) => Date.parse(a.a.start_date) - Date.parse(b.a.start_date));
  const brukt = new Set<Tur>(), ut: Gruppe[] = [];
  l.forEach((anker, i) => {
    if (brukt.has(anker)) return;
    const g = [anker];
    for (const t of l.slice(i + 1)) {
      if (Date.parse(t.a.start_date) - Date.parse(anker.a.start_date) > k.minutter * 60_000) break;
      if (brukt.has(t) || g.some(x => x.p === t.p)) continue;
      if (avstandKm(startsted(anker.a)!, startsted(t.a)!) * 1000 > k.meter) continue;
      if (Math.abs(t.km - anker.km) > k.avvik * Math.max(t.km, anker.km)) continue;
      g.push(t);
    }
    if (g.length < 2) return;
    g.forEach(t => brukt.add(t));
    ut.push({ turer: g, bekreftet: g.some(t => t.a.athlete_count > 1) }); // Stravas eget felt som kontroll.
  });
  return ut;
}

export function lengsteFellestur(turer: Tur[], k: Konfig['fellestur']) {
  const grupper = finnFellesturer(turer.filter(t => !t.privat), k);
  const km = (g: Gruppe) => median(g.turer.map(t => t.km));
  const best = grupper.filter(g => g.bekreftet).sort((a, b) => km(b) - km(a) || b.turer.length - a.turer.length)[0];
  return {
    kontroll: {
      grupper: grupper.length, bekreftet: grupper.filter(g => g.bekreftet).length,
      stravaSierFelles: turer.filter(t => t.a.athlete_count > 1).length,
    },
    tur: best ? {
      dato: best.turer[0].dag, km: Math.round(km(best)), hoydemeter: Math.round(median(best.turer.map(t => t.hm))),
      deltakere: best.turer.map(t => t.navn).sort((a, b) => a.localeCompare(b, 'nb')),
    } : null,
  };
}
