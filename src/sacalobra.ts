import type { Konfig, Medlemmer, RaaSegment, Segmentvei, Wrapped } from './typer.ts';
import { DOGN } from './tid.ts';

/** Varighet i sekunder og hvor stor del av beste snittwatt som regnes som eFTP. */
export const FAKTORER = [[300, .775], [600, .91], [1200, .95], [1800, .99]] as const;
const KURVE = [...FAKTORER, [3600, 1]] as readonly (readonly [number, number])[];
// Luft- og rullemotstand er antatt lik for alle. Avvik havner i motstanden hver rytter kalibreres til.
const CDA = .35, CRR = .004, LUFT = 1.17, DRIVVERK = .975;

/** Beste snittwatt for hver varighet i FAKTORER. Hull på over ti sekunder er pause og teller som null. */
export function besteWatt(t: number[], watt: (number | null)[]): (number | null)[] {
  if (!t.length) return FAKTORER.map(() => null);
  const n = t.at(-1)! - t[0] + 1, sek = new Float64Array(n), sum = new Float64Array(n + 1);
  t.forEach((x, i) => { const a = x - t[0], b = i + 1 < t.length ? t[i + 1] - t[0] : a + 1; sek.fill(watt[i] ?? 0, a, b - a <= 10 ? b : a + 1); });
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + sek[i];
  return FAKTORER.map(([d]) => {
    if (n < d) return null;
    let m = 0; for (let i = d; i <= n; i++) m = Math.max(m, sum[i] - sum[i - d]);
    return Math.round(m / d * 10) / 10;
  });
}

/** Deler veien i biter på minst 100 meter: [lengde, stigning]. */
export function biter({ avstand: d, hoyde: h }: Segmentvei): number[][] {
  const ut: number[][] = [];
  for (let i = 0, j = 1; j < d.length; j++) if (d[j] - d[i] >= 100 || j === d.length - 1 && d[j] > d[i]) { ut.push([d[j] - d[i], (h[j] - h[i]) / (d[j] - d[i])]); i = j; }
  return ut;
}
const halver = (lav: number, hoy: number, forLav: (x: number) => boolean) => { for (let k = 0; k < 50; k++) { const m = (lav + hoy) / 2; if (forLav(m)) lav = m; else hoy = m; } return lav; };
/** Sekunder opp med jevn watt. Tyngden er rytter og sykkel samlet, og medvind er i m/s. */
export function klatretid(vei: number[][], watt: number, tyngde: number, medvind = 0): number {
  return vei.reduce((s, [l, g]) => {
    const c = Math.cos(Math.atan(g)), f = tyngde * 9.81 * (g + CRR) * c;
    return s + l / halver(.1, 30, v => { const r = v - medvind; return v * (f + .5 * LUFT * CDA * r * Math.abs(r)) < watt * DRIVVERK; });
  }, 0);
}
/** Finner tyngden som gir akkurat denne tiden på disse wattene. Den fanger også opp vind og måler, så den er ingen ekte vekt og skal aldri vises. */
export const kalibrer = (vei: number[][], watt: number, tid: number, medvind = 0) => halver(30, 200, m => klatretid(vei, watt, m, medvind) < tid);
/** Watt som kan holdes så lenge, med de samme faktorene som gir eFTP. */
export function holdbar(eftp: number, sek: number): number {
  const i = KURVE.findIndex(([d]) => sek <= d);
  if (i < 0) return eftp; if (!i) return eftp / KURVE[0][1];
  const [a, x] = KURVE[i - 1], [b, y] = KURVE[i]; return eftp / (x + (sek - a) / (b - a) * (y - x));
}
export function forventet(vei: number[][], eftp: number, tyngde: number): number {
  let t = 2100; for (let i = 0; i < 30; i++) t = klatretid(vei, holdbar(eftp, t), tyngde); return t;
}

/** Tegner veien i en flate på 620 × 460 med toppen øverst til høyre. Tredje tall er andelen av tiden, i titusendeler. */
export function tegnVei({ punkter, avstand: d, hoyde: h }: Segmentvei): number[][] {
  const B = 620, H = 460, k = Math.cos(punkter[0][0] * Math.PI / 180); let best: { s: number; p: number[][] } | null = null;
  for (let g = 0; g < 360; g += 2) {
    const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180), p = punkter.map(([la, lo]) => [lo * k * c + la * s, lo * k * s - la * c]);
    const x = p.map(q => q[0]), y = p.map(q => q[1]), x0 = Math.min(...x), y0 = Math.min(...y), hoy = Math.max(...y) - y0, m = Math.min(B / (Math.max(...x) - x0), H / hoy);
    if (y[0] - y.at(-1)! < .6 * hoy || x.at(-1)! < x[0] || best && m <= best.s) continue;
    best = { s: m, p: p.map(([a, b]) => [(a - x0) * m, (b - y0) * m]) };
  }
  if (!best) return [];
  const u = [0]; // Det går saktere der det er bratt.
  for (let i = 1; i < d.length; i++) { const a = Math.max(0, i - 3), b = Math.min(d.length - 1, i + 3); u.push(u[i - 1] + (d[i] - d[i - 1]) * (Math.max(0, (h[b] - h[a]) / (d[b] - d[a] || 1)) + .012)); }
  return best.p.map(([x, y], i) => [Math.round(x), Math.round(y), Math.round(1e4 * u[i] / u.at(-1)!)]);
}

/** Dager før og etter et forsøk uten måler der formen regnes som den samme. Kortere når formen steg fort etterpå. */
export const kalibreringsvindu = (k: Konfig, dag: string) => (k.sacalobra.kalibreringDager as Record<string, number>)[dag.slice(0, 4)] ?? 45;
export interface Segmentkontroll { navn: string; kilde: string; topp: string; tid: number; faktisk: boolean; bom: number | null }
export function lagSacalobra(raa: RaaSegment[], profil: Segmentvei | null, medlemmer: Medlemmer, k: Konfig, til: string): { ut: Wrapped['sacalobra']; kontroll: { ryttere: Segmentkontroll[]; mangler: string[] } } {
  const s = k.sacalobra, ryttere: NonNullable<Wrapped['sacalobra']>['ryttere'] = [], kontroll: Segmentkontroll[] = [], mangler: string[] = [];
  if (!profil) return { ut: null, kontroll: { ryttere: kontroll, mangler } };
  const vei = biter(profil), aarAv = (d: string) => +d.slice(0, 4), vind = (d: string) => (s.medvind as Record<string, number>)[d.slice(0, 4)] ?? 0;
  const dager: string[] = [];
  for (const r of raa) {
    const m = medlemmer[r.prefiks]; if (!m?.med || !r.forsok.length) continue;
    const kand = Object.values(r.turer).flatMap(t => t ? t.watt.flatMap((w, i) => w ? [{ dag: t.dag, sek: FAKTORER[i][0], watt: w, eftp: w * FAKTORER[i][1] }] : []) : []);
    const beste = <T extends { eftp: number }>(l: T[]) => l.reduce<T | null>((a, b) => !a || b.eftp > a.eftp ? b : a, null);
    const iAar = kand.filter(x => aarAv(x.dag) === k.aar && x.dag <= til), topp = beste(iAar), forsok = [...r.forsok].filter(f => f.dag <= til).sort((a, b) => a.dag < b.dag ? -1 : 1);
    const raskest = (aar?: number) => forsok.filter(f => !aar || aarAv(f.dag) === aar).reduce<typeof forsok[number] | null>((a, b) => !a || b.tid < a.tid ? b : a, null);
    const pers = raskest(), aarets = raskest(k.aar);
    // Målt watt fra i år eller i fjor er best. Eldre forsøk er kjørt med en annen vekt og kanskje en annen måler.
    const maalt = forsok.filter(f => f.watt && aarAv(f.dag) >= k.aar - 1).at(-1), uten = aarets ?? raskest(k.aar - 1);
    const naer = !maalt && uten ? beste(kand.filter(x => Math.abs(Date.parse(x.dag) - Date.parse(uten.dag)) <= kalibreringsvindu(k, uten.dag) * DOGN)) : null;
    const f = maalt ?? uten, watt = maalt?.watt ?? (naer && uten ? holdbar(naer.eftp, uten.tid) : null);
    if (!topp || !pers || !f || !watt) { mangler.push(m.navn); continue; }
    const tyngde = kalibrer(vei, watt, f.tid, vind(f.dag));
    // Var et målt forsøk i år selve formtoppen, finnes fasiten allerede.
    const paa = forsok.find(x => x.dag === topp.dag && x.watt), tid = paa ? paa.tid : Math.round(forventet(vei, topp.eftp, tyngde));
    if (paa) dager.push(topp.dag);
    const lang = beste(iAar.filter(x => x.sek >= 1200))?.eftp ?? 0, sikker = !!paa || !!maalt && 1 - lang / topp.eftp <= s.maksSprik;
    // Prøve: skjul dagen med et målt forsøk fra i år, og anslå tiden fra resten av året. Forsøk som tydelig ikke var for fullt, er ikke med.
    const resten = maalt && aarAv(maalt.dag) === k.aar ? beste(iAar.filter(x => x.dag !== maalt.dag)) : null;
    const bom = resten && maalt!.watt! >= .9 * holdbar(resten.eftp, maalt!.tid) ? Math.round(forventet(vei, resten.eftp, tyngde) - maalt!.tid) : null;
    const uker = Array.from({ length: Math.floor((Date.parse(til) - Date.UTC(k.aar, 0, 1)) / (7 * DOGN)) + 1 }, () => 0);
    for (const x of iAar) { const u = uke(x.dag, k.aar); uker[u] = Math.max(uker[u], Math.round(100 * x.eftp / topp.eftp)); }
    ryttere.push({ navn: m.navn, dag: topp.dag, eftp: Math.round(topp.eftp), uker, tid, sikker, pers: pers.tid, iAar: aarets?.tid ?? null });
    kontroll.push({ navn: m.navn, kilde: maalt ? `målt ${Math.round(maalt.watt!)} W ${maalt.dag}` : `antatt ${Math.round(watt)} W ${f.dag}, fra eFTP ${naer!.dag}`, topp: `${Math.round(topp.watt)} W i ${topp.sek / 60} min ${topp.dag}`, tid, faktisk: !!paa, bom });
  }
  ryttere.sort((a, b) => a.tid - b.tid || a.navn.localeCompare(b.navn, 'nb')); kontroll.sort((a, b) => a.tid - b.tid);
  const bom = kontroll.flatMap(x => x.bom === null ? [] : [Math.abs(x.bom)]).sort((a, b) => a - b), dag = dager[0];
  const tegning = tegnVei(profil);
  return {
    ut: ryttere.length < 3 || !tegning.length ? null : { vei: tegning, bom: bom.length < 3 ? null : bom[bom.length >> 1], ryttere, samme: dag && dager.every(d => d === dag) ? { dag, antall: dager.length } : null },
    kontroll: { ryttere: kontroll, mangler },
  };
}
export const uke = (dag: string, aar: number) => Math.floor((Date.parse(dag) - Date.UTC(aar, 0, 1)) / (7 * DOGN));
