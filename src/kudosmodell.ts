import type { Konfig, Medlemmer, Tur, Wrapped } from './typer.ts';
import type { Turvaer } from './vaer.ts';
import { FAKTORER, lagFaktorer, type Faktor } from './faktorer.ts';
import { grupper, rund } from './topplister.ts';
import { korrelasjon } from './kudos.ts';
import { tilfeldig } from './tilfeldig.ts';
import { STANDARD, gjett, kryssvalider, shap, tren } from './tre.ts';

const snitt = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
const kvantil = (l: number[], q: number) => { const s = l.filter(v => !Number.isNaN(v)).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** Åpne turer uten en eneste kudos er trolig skjult fra feeden, så de sier ikke noe om hva som gir kudos. */
const teller = (t: Tur) => !t.privat && t.a.kudos_count > 0;

/** Kudos per 100 følgere mot lengde, med en glattet linje og båndet der halvparten av turene ligger. */
export function lagPlott(turer: Tur[], medlemmer: Medlemmer): Wrapped['kudosplott'] {
  const p = turer.filter(t => teller(t) && medlemmer[t.p]?.folgere).map(t => [t.km, 100 * t.a.kudos_count / medlemmer[t.p].folgere!]);
  if (p.length < 50) return null;
  p.sort((a, b) => a[0] - b[0]);
  const fra = kvantil(p.map(x => x[0]), .02), til = kvantil(p.map(x => x[0]), .98), linje: number[][] = [];
  for (let i = 0; i <= 40; i++) {
    const km = fra + (til - fra) * i / 40, v = p.map(([x, y]) => ({ y, w: Math.exp(-(((x - km) / 12) ** 2) / 2) })).sort((a, b) => a.y - b.y), W = v.reduce((a, x) => a + x.w, 0);
    const kv = (q: number) => { let s = 0; for (const x of v) if ((s += x.w) >= q * W) return x.y; return 0; };
    linje.push([rund(km, 1), rund(v.reduce((a, x) => a + x.w * x.y, 0) / W, 2), rund(kv(.25), 2), rund(kv(.75), 2)]);
  }
  return { punkter: p.map(([x, y]) => [rund(x, 1), rund(y, 1)]), linje, r: rund(korrelasjon(p.map(x => x[0]), p.map(x => x[1])), 2) };
}

/** Mulige overraskelser, de mest uventede først: faktor, og to verdier som sammenlignes. */
const PAR: [Faktor, (v: number[]) => number, (v: number[]) => number][] = [
  ['fart', v => kvantil(v, .1), v => kvantil(v, .9)], ['regn', () => 3, () => 0], ['maaned', () => 3, () => 10], ['egentittel', () => 1, () => 0],
  ['terreng', () => 1, () => 0], ['tittellengde', v => kvantil(v, .1), v => kvantil(v, .9)], ['klokka', () => 7, () => 17], ['ukedag', () => 6, () => 2], ['emoji', () => 1, () => 0], ['pause', () => 7, () => 1], ['temperatur', () => 18, () => 2], ['bilder', () => 1, () => 0], ['pendling', () => 1, () => 0], ['rekorder', () => 20, () => 0],
];

export function lagKudosmodell(alle: Tur[], k: Konfig, vaer: (t: Tur) => Turvaer | null) {
  const g = k.kudosmodell, aapne = [...grupper(alle.filter(teller), t => t.p).values()].filter(l => l.length >= k.snitt.minTurer), turer = aapne.flat();
  if (turer.length < g.minTurer) return { ut: null, funn: [] };
  // Hver tur måles mot rytterens egne turer, så antall følgere ikke avgjør. Logaritmen gjør at «dobbelt så mye» teller likt for alle.
  const y = aapne.flatMap(l => { const v = l.map(t => Math.log(t.a.kudos_count + 1)), m = snitt(v); return v.map(x => x - m); });
  const F = lagFaktorer(turer, alle, [k.hjemsted.lat, k.hjemsted.lng], k.hjemsted.radiusKm, vaer), X = F.map(f => FAKTORER.map(n => f[n]));
  const { r2 } = kryssvalider(X, y), modell = tren(X, y), P = X.map(x => shap(modell, x));
  const vekt = FAKTORER.map((_, j) => snitt(P.map(p => Math.abs(p[j])))), sumVekt = vekt.reduce((a, b) => a + b, 0);

  // Overraskelser: bytt ut én faktor på alle turene og se hva modellen sier. Må holde i nesten alle omkamper med andre ryttere.
  const kontrast = (m: ReturnType<typeof tren>, f: Faktor, a: number, b: number) => { const j = FAKTORER.indexOf(f), utvalg = X.filter((_, i) => i % 3 === 0), med = (v: number) => snitt(utvalg.map(x => gjett(m, x.map((w, n) => n === j ? v : w)))); return med(a) - med(b); };
  const r = tilfeldig(11), ider: number[][] = []; let n0 = 0; for (const l of aapne) { ider.push(l.map((_, i) => n0 + i)); n0 += l.length; }
  const omkamper = Array.from({ length: g.omkamper }, () => { const i = ider.flatMap(() => ider[Math.floor(r() * ider.length)]); return tren(i.map(n => X[n]), i.map(n => y[n]), { ...STANDARD, traer: 120 }); });
  const funn = PAR.map(([f, a, b]) => {
    const v = X.map(x => x[FAKTORER.indexOf(f)]), A = a(v), B = b(v), e = kontrast(modell, f, A, B), l = omkamper.map(m => kontrast(m, f, A, B)).sort((x, z) => x - z);
    return { id: f, prosent: Math.round(100 * (Math.exp(e) - 1)), stabil: l.filter(x => Math.sign(x) === Math.sign(e)).length / (l.length || 1), fra: Math.round(100 * (Math.exp(l[Math.floor(l.length * .1)]) - 1)), til: Math.round(100 * (Math.exp(l[Math.floor(l.length * .9)]) - 1)) };
  });
  const rang = (j: number) => { const v = X.map(x => x[j]), s = [...new Set(v.filter(x => !Number.isNaN(x)))].sort((a, b) => a - b), alleV = v.filter(x => !Number.isNaN(x)).sort((a, b) => a - b); const m = new Map(s.map((x, i) => [x, s.length < 3 ? i * 9 : Math.round(9 * alleV.indexOf(x) / alleV.length)])); return (x: number) => m.get(x) ?? 4; };
  const rader = FAKTORER.map((id, j) => ({ id, j })).sort((a, b) => vekt[b.j] - vekt[a.j]).slice(0, g.vist).map(({ id, j }) => {
    const farge = rang(j); // Sortert per faktor, så ingen enkelttur kan følges fra rad til rad.
    return { id: id as string, andel: Math.round(100 * vekt[j] / sumVekt), punkter: P.map((p, i) => [Math.round(p[j] * 1000), farge(X[i][j])]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat() };
  });
  const ut: Wrapped['kudosmodell'] = r2 < g.minTreff ? null : {
    turer: turer.length, treff: Math.round(100 * r2), rader, samlet: P.map(p => Math.round(1000 * p.reduce((a, b) => a + b, 0))).sort((a, b) => a - b),
    overraskelser: funn.filter(f => f.stabil >= g.minStabil && Math.abs(f.prosent) >= g.minEffekt).slice(0, 3).map(({ id, prosent }) => ({ id, prosent })),
    uten: ['emoji', 'klokka', 'temperatur', 'ukedag'].filter(f => funn.some(x => x.id === f && Math.abs(x.prosent) < g.maksUten)).slice(0, 2),
  };
  return { ut, funn };
}
