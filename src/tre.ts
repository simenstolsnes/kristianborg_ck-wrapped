import { tilfeldig } from './tilfeldig.ts';

/** Et beslutningstre som liste. Blad har f = -1. n er antall rader som havnet i noden. */
interface Node { f: number; t: number; v: number; h: number; b: number; n: number }
export interface Skog { start: number; traer: Node[][]; grenser: number[][] }
interface Valg { traer: number; dybde: number; fart: number; minBlad: number; utvalg: number }
export const STANDARD: Valg = { traer: 220, dybde: 3, fart: .05, minBlad: 15, utvalg: .7 };

const snitt = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
/** Hvilken bolk verdien faller i. Manglende verdier får bolk 0. */
const bolk = (g: number[], v: number) => { if (Number.isNaN(v)) return 0; let i = 0; while (i < g.length && v > g[i]) i++; return i + 1; };

/** Gradientforsterkede trær med kvadratisk tap. Hvert nye tre retter opp feilene de forrige gjorde. Lik hver gang. */
export function tren(X: number[][], y: number[], valg = STANDARD): Skog {
  const p = X[0].length, r = tilfeldig(2026);
  const grenser = Array.from({ length: p }, (_, f) => { const s = [...new Set(X.map(x => x[f]).filter(v => !Number.isNaN(v)))].sort((a, b) => a - b); const n = Math.min(24, s.length - 1); return [...new Set(Array.from({ length: Math.max(0, n) }, (_, i) => { const j = Math.floor((i + 1) * s.length / (n + 1)); return (s[j - 1] + s[j]) / 2; }))]; });
  const B = X.map(x => x.map((v, f) => bolk(grenser[f], v))), start = snitt(y), naa = y.map(() => start), traer: Node[][] = [];
  for (let k = 0; k < valg.traer; k++) {
    const rest = y.map((v, i) => v - naa[i]), tre: Node[] = [];
    const bygg = (rader: number[], d: number): number => {
      const s = rader.reduce((a, i) => a + rest[i], 0), id = tre.push({ f: -1, t: 0, v: s / (rader.length + 3) * valg.fart, h: 0, b: 0, n: rader.length }) - 1;
      if (d === valg.dybde || rader.length < 2 * valg.minBlad) return id;
      let best = 1e-9, bf = -1, bt = 0; const foer = s * s / rader.length;
      for (let f = 0; f < p; f++) {
        const m = grenser[f].length + 2, S = new Float64Array(m), N = new Uint32Array(m); for (const i of rader) { S[B[i][f]] += rest[i]; N[B[i][f]]++; }
        for (let t = 0, sv = 0, nv = 0; t < m - 1; t++) { sv += S[t]; nv += N[t]; const nh = rader.length - nv; if (nv < valg.minBlad || nh < valg.minBlad) continue; const g = sv * sv / nv + (s - sv) ** 2 / nh - foer; if (g > best) { best = g; bf = f; bt = t; } }
      }
      if (bf < 0) return id;
      const v = bygg(rader.filter(i => B[i][bf] <= bt), d + 1), h = bygg(rader.filter(i => B[i][bf] > bt), d + 1);
      tre[id] = { ...tre[id], f: bf, t: bt, h: v, b: h }; return id;
    };
    const utvalg = y.map((_, i) => i).filter(() => r() < valg.utvalg); if (utvalg.length < 2 * valg.minBlad) break;
    bygg(utvalg, 0); traer.push(tre); B.forEach((b, i) => { naa[i] += blad(tre, b); });
  }
  return { start, traer, grenser };
}
const blad = (t: Node[], b: number[]) => { let i = 0; while (t[i].f >= 0) i = b[t[i].f] <= t[i].t ? t[i].h : t[i].b; return t[i].v; };
export const gjett = (s: Skog, x: number[]) => { const b = x.map((v, f) => bolk(s.grenser[f], v)); return s.start + s.traer.reduce((a, t) => a + blad(t, b), 0); };

/** Shapley-verdier: hvor mye hver faktor trakk gjettet opp eller ned. Summen er alltid gjettet minus snittet. */
export function shap(s: Skog, x: number[]): number[] {
  const b = x.map((v, f) => bolk(s.grenser[f], v)), ut = x.map(() => 0);
  for (const t of s.traer) {
    const F = [...new Set(t.filter(n => n.f >= 0).map(n => n.f))], m = F.length; if (!m) continue;
    const verdi = (i: number, S: number): number => { const n = t[i]; if (n.f < 0) return n.v; if (S >> F.indexOf(n.f) & 1) return verdi(b[n.f] <= n.t ? n.h : n.b, S); return (t[n.h].n * verdi(n.h, S) + t[n.b].n * verdi(n.b, S)) / n.n; };
    const V = Array.from({ length: 1 << m }, (_, S) => verdi(0, S)), fak = [1]; for (let i = 1; i <= m; i++) fak.push(fak[i - 1] * i);
    for (let j = 0; j < m; j++) for (let S = 0; S < 1 << m; S++) if (!(S >> j & 1)) { let k = 0; for (let q = S; q; q &= q - 1) k++; ut[F[j]] += fak[k] * fak[m - k - 1] / fak[m] * (V[S | 1 << j] - V[S]); }
  }
  return ut;
}
/** Andel av variasjonen modellen forklarer på turer den ikke har sett. */
export function kryssvalider(X: number[][], y: number[], valg = STANDARD, deler = 5): { r2: number; gjettet: number[] } {
  const r = tilfeldig(5), del = y.map(() => Math.floor(r() * deler)), gjettet = y.map(() => 0);
  for (let d = 0; d < deler; d++) { const inn = del.flatMap((v, i) => v === d ? [] : [i]), s = tren(inn.map(i => X[i]), inn.map(i => y[i]), valg); del.forEach((v, i) => { if (v === d) gjettet[i] = gjett(s, X[i]); }); }
  const m = snitt(y); return { r2: 1 - y.reduce((a, v, i) => a + (v - gjettet[i]) ** 2, 0) / y.reduce((a, v) => a + (v - m) ** 2, 0), gjettet };
}
