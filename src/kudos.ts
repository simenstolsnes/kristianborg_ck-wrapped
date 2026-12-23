import type { Medlemmer, RaaMedlem, Tur, Wrapped } from './typer.ts';
import { grupper, ranger, rund, sum } from './topplister.ts';

const normal = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb');
/** Strava viser kudosgivere som fornavn og forbokstav: «Simen S.» */
export function standardKudosnavn(navn: string): string {
  const d = navn.trim().split(/\s+/);
  return d.length > 1 ? `${d.slice(0, -1).join(' ')} ${d.at(-1)![0]}.` : navn;
}
/** Navneliste → prefiks. Deler to medlemmer navn, er det tvetydig og telles ikke. */
export function kudosOppslag(medlemmer: Medlemmer): { finn: Map<string, string>; tvetydige: Set<string> } {
  const eiere = new Map<string, Set<string>>();
  for (const [p, m] of Object.entries(medlemmer)) {
    if (!m.med) continue;
    for (const n of m.kudosnavn ?? [standardKudosnavn(m.navn)]) {
      const s = eiere.get(normal(n)) ?? new Set(); s.add(p); eiere.set(normal(n), s);
    }
  }
  const finn = new Map<string, string>(), tvetydige = new Set<string>();
  for (const [n, s] of eiere) if (s.size > 1) tvetydige.add(n); else finn.set(n, [...s][0]);
  return { finn, tvetydige };
}

export function korrelasjon(x: number[], y: number[]): number {
  if (x.length < 3) return 0;
  const mx = sum(x, v => v) / x.length, my = sum(y, v => v) / y.length;
  let xy = 0, xx = 0, yy = 0;
  x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}

export function lagKudos(alle: Tur[], raa: RaaMedlem[], medlemmer: Medlemmer, minTurer: number) {
  const turer = alle.filter(t => !t.privat); // Gjelder alt under, også totalen. Noen private turer har kudos fra før de ble skjult.
  const snitt = (l: Tur[]) => l.length ? sum(l, t => t.a.kudos_count) / l.length : 0;
  const per = [...grupper(turer, t => t.p).entries()];
  const total = sum(turer, t => t.a.kudos_count);

  const klasser = ([['Under 30 km', 0, 30], ['30–60 km', 30, 60], ['60–100 km', 60, 100], ['Over 100 km', 100, Infinity]] as const)
    .map(([navn, fra, til]) => { const l = turer.filter(t => t.km >= fra && t.km < til); return { navn, snitt: rund(snitt(l), 1), turer: l.length }; });

  const { finn, tvetydige } = kudosOppslag(medlemmer);
  const kudosFil = new Map(raa.filter(r => r.kudos).map(r => [r.prefiks, r.kudos!]));
  const kontroll = { turerMedGivere: 0, turerUtenGivere: 0, fraMedlemmer: 0, fraAndre: 0, tvetydige: 0, tvetydigeNavn: [...tvetydige] };
  const ga = new Map<string, number>(), par = new Map<string, number>();
  for (const t of turer) {
    if (!t.a.kudos_count) continue;
    const givere = kudosFil.get(t.p)?.[t.a.id];
    if (!givere) { kontroll.turerUtenGivere++; continue; }
    kontroll.turerMedGivere++;
    for (const g of givere) {
      const n = normal(`${g.firstname} ${g.lastname}`);
      if (tvetydige.has(n)) { kontroll.tvetydige++; continue; }
      const p = finn.get(n);
      if (!p || p === t.p) { kontroll.fraAndre++; continue; }
      kontroll.fraMedlemmer++;
      ga.set(p, (ga.get(p) ?? 0) + 1);
      const n2 = [p, t.p].sort().join('|');
      par.set(n2, (par.get(n2) ?? 0) + 1);
    }
  }
  // Delvis hentede givere gir skjeve lister. Vis dem først når nesten alt er på plass.
  const komplett = kontroll.turerMedGivere > 0 && kontroll.turerUtenGivere / (kontroll.turerMedGivere + kontroll.turerUtenGivere) < 0.02;
  let nett: Wrapped['kudos']['nett'] = null;
  if (komplett && par.size >= 3) {
    const styrke = new Map<string, number>();
    for (const [n, v] of par) for (const p of n.split('|')) styrke.set(p, (styrke.get(p) ?? 0) + v);
    const med = [...styrke].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
    nett = {
      navn: med.map(p => medlemmer[p].navn),
      baand: [...par].map(([n, antall]) => { const [a, b] = n.split('|').map(p => med.indexOf(p)); return { a, b, antall }; })
        .filter(b => b.a >= 0 && b.b >= 0).sort((x, y) => y.antall - x.antall).slice(0, 12),
    };
  }

  const folgere = per.flatMap(([p, t]) => {
    const f = medlemmer[p].folgere;
    return f && t.length >= minTurer ? [{ navn: t[0].navn, verdi: 100 * snitt(t) / f, folgere: f, perTur: rund(snitt(t), 1) }] : [];
  });
  const todel = (f: (t: Tur) => boolean) => {
    const med = turer.filter(f), uten = turer.filter(t => !f(t));
    return med.length >= 10 && uten.length >= 10 ? { med: rund(snitt(med), 1), uten: rund(snitt(uten), 1), turerMed: med.length, turerUten: uten.length } : null;
  };
  const feil = [Math.round(total * 0.47), Math.round(total * 1.83)];
  const quiz = total % 3 === 0 ? [total, ...feil] : total % 3 === 1 ? [feil[0], total, feil[1]] : [...feil, total];
  const ut: Wrapped['kudos'] = {
    perTur: rund(snitt(turer), 1), klasser, korrelasjon: rund(korrelasjon(turer.map(t => t.km), turer.map(t => t.a.kudos_count)), 2),
    fikk: ranger(per.map(([, t]) => ({ navn: t[0].navn, verdi: sum(t, x => x.a.kudos_count) })), 0, 3),
    perTurListe: ranger(per.filter(([, t]) => t.length >= minTurer).map(([, t]) => ({ navn: t[0].navn, verdi: snitt(t) })), 1, 3),
    ga: komplett ? ranger([...ga].map(([p, v]) => ({ navn: medlemmer[p].navn, verdi: v })), 0, 3) : null,
    perFolger: folgere.length >= 3 ? ranger(folgere, 1, 3) : null,
    nett, bilde: todel(t => t.a.total_photo_count > 0), kommentar: todel(t => t.a.comment_count > 0), quiz,
  };
  return { ut, total, kontroll };
}
