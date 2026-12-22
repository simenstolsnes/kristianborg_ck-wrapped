import type { Konfig, Tur, Wrapped } from './typer.ts';
import { startsted } from './turer.ts';
import { tilfeldig } from './tilfeldig.ts';
import { EUROPARUTE, KOL, MAKSUTSNITT, RAD, X, Y, flytt, nett, type Omraade } from '../visning/nett.ts';
import kart from '../visning/kart.json' with { type: 'json' };

type Punkt = [number, number];
/** Tolker Googles format for rutelinjer. En ødelagt linje gir ingen punkter. */
export function tolkLinje(s: string): Punkt[] {
  const ut: Punkt[] = []; let i = 0, lat = 0, lon = 0;
  const neste = () => { let r = 0, skift = 0, b; do { if (i >= s.length) return null; b = s.charCodeAt(i++) - 63; r |= (b & 31) << skift; skift += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { const a = neste(), b = neste(); if (a === null || b === null) return []; ut.push([(lat += a) / 1e5, (lon += b) / 1e5]); }
  return ut;
}
export function kodLinje(l: Punkt[]): string {
  let a = 0, b = 0;
  const tall = (v: number) => { let n = v < 0 ? ~(v << 1) : v << 1, s = ''; while (n >= 32) { s += String.fromCharCode((32 | n & 31) + 63); n >>= 5; } return s + String.fromCharCode(n + 63); };
  return l.map(([x, y]) => { const la = Math.round(x * 1e5), lo = Math.round(y * 1e5), s = tall(la - a) + tall(lo - b); a = la; b = lo; return s; }).join('');
}
const meter = (a: number[], b: number[]) => Math.hypot((a[0] - b[0]) * 110_900, (a[1] - b[1]) * 111_320 * Math.cos(a[0] * Math.PI / 180));

/**
 * Sirkelen som skjules rundt start og slutt. Sentrum flyttes tilfeldig, men likt for samme sted,
 * så midten av hullet ikke er hjemmet. Den dekker alltid minst «skjul» meter rundt punktet.
 */
function skjulSirkel(p: number[], rytter: string, skjul: number) {
  let fro = 7; for (const c of `${rytter} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`) fro = Math.imul(fro ^ c.charCodeAt(0), 16777619);
  const r = tilfeldig(fro), v = r() * 2 * Math.PI, d = Math.sqrt(r()) * skjul / 2;
  return { sentrum: [p[0] + d * Math.cos(v) / 110_900, p[1] + d * Math.sin(v) / (111_320 * Math.cos(p[0] * Math.PI / 180))], radius: skjul * 1.5 };
}

export function lagVarmekart(turer: Tur[], k: Konfig['varmekart'], omraader = kart.omraader as unknown as Omraade[]) {
  const aapne = turer.filter(t => !t.privat); // Private turer er aldri med på kartet.
  const linjer = aapne.map(t => ({ t, l: tolkLinje(t.a.map?.summary_polyline ?? '') })).filter(x => x.l.length > 1);
  const ryttere = [...new Set(linjer.map(x => x.t.p))], ord = Math.ceil(ryttere.length / 32);
  const hjem = (p: number[]) => omraader.map(o => ({ o, d: meter([o.lat, o.lon], p) })).filter(x => x.d < x.o.km * 500).sort((a, b) => a.d - b.d)[0]?.o.id;
  const per = new Map<string, { turer: number; folk: Set<string> }>(), start = new Map<Tur, { id?: string; rute: string }>(); let utenfor = 0;
  for (const { t, l } of linjer) {
    const p = startsted(t.a) ?? l[0], id = hjem(p), rute = `${Math.floor(p[1] / EUROPARUTE)},${Math.floor(p[0] / EUROPARUTE)}`;
    if (id) { const g = per.get(id) ?? { turer: 0, folk: new Set() }; g.turer++; g.folk.add(t.p); per.set(id, g); } else utenfor++;
    start.set(t, { id, rute });
  }
  const valgte = omraader.filter(o => (per.get(o.id)?.turer ?? 0) >= k.minTurer && per.get(o.id)!.folk.size >= k.minRyttere)
    .sort((a, b) => Number(k.faste.includes(b.id)) - Number(k.faste.includes(a.id)) || per.get(b.id)!.turer - per.get(a.id)!.turer).slice(0, k.maksOmraader)
    .sort((a, b) => per.get(a.id)!.turer - per.get(b.id)!.turer); // Det største kommer sist.

  // Turene i områdene samles i én prikk hver. Resten får små prikker i et grovt rutenett.
  const europa = new Map<string, { n: number; folk: Set<string> }>();
  for (const [t, { id, rute }] of start) if (!valgte.some(o => o.id === id)) { const e = europa.get(rute) ?? { n: 0, folk: new Set() }; e.n++; e.folk.add(t.p); europa.set(rute, e); }

  const tell = (o: Omraade) => {
    const n = nett(o), egne = new Uint8Array(KOL * RAD), naer = new Uint16Array(KOL * RAD), folk = Array.from({ length: ord }, () => new Uint32Array(KOL * RAD));
    for (const { t, l } of linjer) {
      const skjul = [l[0], l.at(-1)!, ...(startsted(t.a) ? [startsted(t.a)!] : [])].map(p => ({ p, ...skjulSirkel(p, t.p, k.skjulMeter) }));
      const ruter = new Set<number>(), r = ryttere.indexOf(t.p);
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]]; if (meter(a, b) > 5000) continue; // Hull i sporet, ikke en vei.
        const x0 = (X(a[1]) - n.x) / n.rute, y0 = (Y(a[0]) - n.y) / n.rute, x1 = (X(b[1]) - n.x) / n.rute, y1 = (Y(b[0]) - n.y) / n.rute;
        if (Math.max(x0, x1) < 1 || Math.min(x0, x1) >= KOL - 1 || Math.max(y0, y1) < 1 || Math.min(y0, y1) >= RAD - 1) continue;
        const steg = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
        for (let j = 0; j <= steg; j++) {
          const f = j / steg, x = Math.floor(x0 + (x1 - x0) * f), y = Math.floor(y0 + (y1 - y0) * f); if (x < 1 || y < 1 || x >= KOL - 1 || y >= RAD - 1) continue;
          const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
          // Ruten har utstrekning, så hele diagonalen legges til.
          const slingring = meter([o.lat, o.lon], [o.lat, o.lon + n.rute * 180 / Math.PI]) * 1.5;
          if (skjul.some(s => meter(p, s.sentrum) < s.radius + slingring)) continue;
          ruter.add(y * KOL + x);
        }
      }
      const rundt = new Set<number>();
      for (const c of ruter) { egne[c] = 1; for (const dy of [-KOL, 0, KOL]) for (const dx of [-1, 0, 1]) rundt.add(c + dy + dx); }
      for (const c of rundt) { naer[c]++; folk[r >> 5][c] |= 1 << (r & 31); }
    }
    // Linjene fra Strava er forenklet, så samme vei kan havne i naborutene. Derfor telles rutene rett rundt med.
    const bits = (c: number) => { let s = 0; for (const f of folk) for (let v = f[c]; v; v &= v - 1) s++; return s; };
    const synlige: [number, number][] = []; let skjult = 0;
    egne.forEach((v, c) => { if (!v) return; if (bits(c) < k.minRyttere) skjult++; else synlige.push([c, naer[c]]); });
    return { synlige, skjult };
  };
  const ut = valgte.map(o => {
    // Teller først i det største utsnittet, og velger så det minste som får med nesten alle veiene som vises.
    const stor = tell({ ...o, km: o.km * MAKSUTSNITT }).synlige, m = o.km * MAKSUTSNITT * 1.25 / KOL;
    const kol = stor.map(([c]) => (c % KOL + .5 - KOL / 2) * m).sort((a, b) => a - b), rad = stor.map(([c]) => (RAD / 2 - Math.floor(c / KOL) - .5) * m).sort((a, b) => a - b);
    const kant = (l: number[]) => [l[Math.floor(l.length * .02)] ?? 0, l[Math.ceil(l.length * .98) - 1] ?? 0], [v, h] = kant(kol), [s, n] = kant(rad);
    const km = Math.min(Math.round(o.km * MAKSUTSNITT), Math.ceil(Math.max(o.km, (h - v) / .8, (n - s) / .8 * 16 / 9)));
    // Midten flyttes bare så mye som trengs. Får ikke alt plass, velges stedet som får med flest ruter.
    const midt = (l: number[], fra: number, til: number, plass: number) => {
      if (til - fra <= plass) return Math.round(Math.max(til - plass / 2, Math.min(fra + plass / 2, 0)));
      let best = 0, flest = -1;
      for (let i = 0, j = 0; i < l.length; i++) { while (j < l.length && l[j] <= l[i] + plass) j++; const m = l[i] + plass / 2; if (j - i > flest || j - i === flest && Math.abs(m) < Math.abs(best)) { flest = j - i; best = m; } }
      return Math.round(best);
    };
    const utsnitt = [midt(kol, v, h, km * .8), midt(rad, s, n, km * .8 * 9 / 16), km], { synlige, skjult } = tell(flytt(o, utsnitt));
    const innenfor = (b: number[]) => stor.filter(([c]) => Math.abs((c % KOL + .5 - KOL / 2) * m - b[0]) < b[2] / 2 && Math.abs((RAD / 2 - Math.floor(c / KOL) - .5) * m - b[1]) < b[2] * 9 / 32).length / (stor.length || 1);
    const celler: number[] = []; let maks = 0, forrige = 0;
    for (const [c, antall] of synlige) { celler.push(c - forrige, antall); forrige = c; maks = Math.max(maks, antall); }
    const g = per.get(o.id)!;
    return { omr: { id: o.id, turer: g.turer, ryttere: g.folk.size, maks, utsnitt, celler }, kontroll: { navn: o.navn, turer: g.turer, ryttere: g.folk.size, ruter: synlige.length, skjult, foer: innenfor([0, 0, o.km]), naa: innenfor(utsnitt) } };
  }).filter(x => x.omr.celler.length);
  const resultat: Wrapped['varmekart'] = ut.length ? {
    turer: linjer.length, omraader: ut.map(x => x.omr),
    europa: [...europa].filter(([, e]) => e.folk.size >= k.minRyttere).map(([r, e]) => [...r.split(',').map(Number), e.n]),
  } : null;
  return { ut: resultat, kontroll: { medLinje: linjer.length, private: turer.length - aapne.length, utenLinje: aapne.length - linjer.length, utenfor, mangler: k.faste.filter(f => !ut.some(x => x.omr.id === f)).length, omraader: ut.map(x => x.kontroll) } };
}
