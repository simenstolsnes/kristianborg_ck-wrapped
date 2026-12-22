import type { Fasthet, FrostRad, Konfig, Kuriosum, Stasjon, Tur, Vaerresultat } from './typer.ts';
import { avstandKm, dagerMellom, osloTilUtc, TIME } from './tid.ts';
import { startsted } from './turer.ts';
import { grupper, rund, sum } from './topplister.ts';

export const ELEMENT = { nedbor: 'sum(precipitation_amount PT1H)', temp: 'air_temperature', vind: 'wind_speed' } as const;
export const DOGNNEDBOR = 'sum(precipitation_amount P1D)';
export type Element = keyof typeof ELEMENT;
export type Klasse = 'dritt' | 'fint' | 'greit' | 'ukjent';

/** Oppslag stasjon → element → tidspunkt. Manglende verdier finnes ikke, og blir aldri 0. */
export class Vaerarkiv {
  stasjoner: { id: string; pos: number[]; moh: number | null }[];
  data = new Map<string, Map<number, number>>();
  retning: Nedborretning;
  constructor(stasjoner: Stasjon[], rader: FrostRad[]) {
    this.stasjoner = stasjoner.map(s => ({ id: s.id, pos: [s.geometry.coordinates[1], s.geometry.coordinates[0]], moh: s.masl ?? null }));
    const navn = new Map(Object.entries(ELEMENT).map(([k, v]) => [v as string, k]));
    for (const r of rader) {
      const id = r.sourceId.split(':')[0], t = Date.parse(r.referenceTime);
      for (const o of r.observations) {
        const e = navn.get(o.elementId);
        if (!e || typeof o.value !== 'number' || !Number.isFinite(o.value)) continue;
        if ((o.qualityCode ?? 0) >= 5) continue; // Svært usikker eller feil.
        let v = o.value;
        if (e === 'nedbor') { if (v === -1) v = 0; else if (v < 0) continue; } // -1 betyr «ingen nedbør».
        else if (e === 'vind' && v < 0) continue;
        const n = `${id}|${e}`; let m = this.data.get(n);
        if (!m) this.data.set(n, m = new Map());
        m.set(t, v);
      }
    }
    this.retning = nedborretning(this.data, rader);
    // Resten av koden regner med timen før tidsstempelet.
    if (this.retning.gjelder === 'etter') for (const [n, m] of this.data) if (n.endsWith('|nedbor')) this.data.set(n, new Map([...m].map(([t, v]) => [t + TIME, v])));
  }
  /** Nærmeste brukbare stasjon med minst `krav` av tidspunktene. */
  finn(e: Element, pos: number[], moh: [number, number] | null, tider: number[], krav: number, k: Konfig['vaer']) {
    const maks = e === 'nedbor' ? k.maksKmNedbor : k.maksKmTempVind;
    const kandidater = this.stasjoner.map(s => ({ s, km: avstandKm(pos, s.pos) })).filter(x => x.km <= maks)
      .filter(({ s }) => e !== 'temp' || !moh || s.moh === null || (s.moh >= moh[0] - k.maksHoydeforskjell && s.moh <= moh[1] + k.maksHoydeforskjell))
      .sort((a, b) => a.km - b.km);
    for (const { s, km } of kandidater) {
      const m = this.data.get(`${s.id}|${e}`);
      if (!m) continue;
      const verdier = tider.map(t => m.get(t));
      if (verdier.filter(v => v !== undefined).length >= krav) return { stasjon: s.id, km, verdier };
    }
    return null;
  }
}
export interface Nedborretning { gjelder: 'før' | 'etter'; kontrollert: boolean; dogn: number; avvikFor: number; avvikEtter: number }
/** Frost sier ikke om timesnedbøren gjelder timen før eller etter tidsstempelet. Døgnsummen (06–06 UTC) avgjør. */
function nedborretning(data: Map<string, Map<number, number>>, rader: FrostRad[]): Nedborretning {
  let dogn = 0, a = 0, b = 0;
  for (const r of rader) for (const o of r.observations) {
    if (o.elementId !== DOGNNEDBOR || o.timeOffset !== 'PT6H' || typeof o.value !== 'number' || (o.qualityCode ?? 0) >= 5) continue;
    const m = data.get(`${r.sourceId.split(':')[0]}|nedbor`), t6 = Date.parse(r.referenceTime) + 6 * TIME;
    const v = Array.from({ length: 25 }, (_, i) => m?.get(t6 - (24 - i) * TIME)); // Kl. 06 dagen før til og med kl. 06.
    if (v.some(x => x === undefined) || v[0] === v[24]) continue; // Bare døgn der svarene er ulike.
    const fasit = Math.max(0, o.value), alle = sum(v as number[], x => x);
    dogn++; a += Math.abs(alle - v[0]! - fasit); b += Math.abs(alle - v[24]! - fasit);
  }
  const kontrollert = dogn >= 10 && Math.min(a, b) < .6 * Math.max(a, b);
  return { gjelder: kontrollert && b < a ? 'etter' : 'før', kontrollert, dogn, avvikFor: dogn ? rund(a / dogn, 2) : 0, avvikEtter: dogn ? rund(b / dogn, 2) : 0 };
}
const snitt = (l: number[]) => sum(l, x => x) / l.length;
const bare = (l: (number | undefined)[]) => l.filter((x): x is number => x !== undefined);

export interface Turvaer { klasse: Klasse; nedbor: number | null; temp: number | null; vind: number | null; avstander: Partial<Record<Element, number>> }

/** Været mens turen varte. Timesnedbør gjelder timen FØR tidsstempelet, og randtimene vektes etter overlapp. */
export function turvaer(t: Tur, arkiv: Vaerarkiv, k: Konfig['vaer']): Turvaer {
  const pos = startsted(t.a);
  const ut: Turvaer = { klasse: 'ukjent', nedbor: null, temp: null, vind: null, avstander: {} };
  if (!pos) return ut;
  const start = Date.parse(t.a.start_date), slutt = start + Math.max(t.a.elapsed_time, 60) * 1000;
  const fra = Math.floor(start / TIME) * TIME, til = Math.ceil(slutt / TIME) * TIME;
  const stempler: number[] = []; for (let x = fra; x <= til; x += TIME) stempler.push(x);
  const regnstempler = stempler.slice(1);
  const moh: [number, number] | null = t.a.elev_low !== undefined && t.a.elev_high !== undefined ? [t.a.elev_low, t.a.elev_high] : null;
  const n = arkiv.finn('nedbor', pos, moh, regnstempler, regnstempler.length, k);
  const T = arkiv.finn('temp', pos, moh, stempler, stempler.length, k);
  const v = arkiv.finn('vind', pos, moh, stempler, stempler.length, k);
  if (n) {
    ut.nedbor = sum(regnstempler.map((s, i) => n.verdier[i]! * (Math.min(s, slutt) - Math.max(s - TIME, start)) / TIME), x => x);
    ut.avstander.nedbor = n.km;
  }
  if (T) { ut.temp = snitt(bare(T.verdier)); ut.avstander.temp = T.km; }
  if (v) { ut.vind = Math.max(...bare(v.verdier)); ut.avstander.vind = v.km; }
  if (ut.nedbor === null || ut.temp === null || ut.vind === null) return ut;
  const g = k.tur;
  ut.klasse = ut.nedbor >= g.drittNedborMm || ut.temp < g.drittTemp || ut.vind >= g.drittVind ? 'dritt'
    : ut.nedbor === 0 && ut.temp >= g.fintTemp && ut.vind < g.fintVind ? 'fint' : 'greit';
  return ut;
}

export interface Dagvaer { dag: string; klasse: Klasse; nedbor: number | null }
export function dagvaer(dag: string, arkiv: Vaerarkiv, k: Konfig): Dagvaer {
  const g = k.vaer.dag, h = k.hjemsted, pos = [h.lat, h.lng], moh: [number, number] = [h.moh, h.moh];
  const t0 = osloTilUtc(dag, g.fraTime), antall = g.tilTime - g.fraTime;
  const regn = Array.from({ length: antall }, (_, i) => t0 + (i + 1) * TIME), punkt = Array.from({ length: antall + 1 }, (_, i) => t0 + i * TIME);
  const n = arkiv.finn('nedbor', pos, moh, regn, g.minTimer, k.vaer), T = arkiv.finn('temp', pos, moh, punkt, g.minTimer, k.vaer), v = arkiv.finn('vind', pos, moh, punkt, g.minTimer, k.vaer);
  const nedbor = n ? rund(sum(bare(n.verdier), x => x), 1) : null;
  if (nedbor === null || !T || !v) return { dag, klasse: 'ukjent', nedbor };
  const temp = bare(T.verdier), vind = bare(v.verdier);
  const dritt = nedbor >= g.drittNedborMm || snitt(temp) < g.drittTemp || vind.filter(x => x >= g.drittVind).length >= g.drittVindTimer;
  // Mangler en regntime, kan vi ikke love opphold.
  const fint = nedbor === 0 && bare(n!.verdier).length === antall && Math.max(...temp) >= g.fintMaksTemp && snitt(vind) < g.fintVind;
  return { dag, klasse: dritt ? 'dritt' : fint ? 'fint' : 'greit', nedbor };
}

export function rangerFasthet(turer: Tur[], dager: Dagvaer[], k: Konfig['vaer']['rangering']): Fasthet[] {
  const iSesong = dager.filter(d => { const m = Number(d.dag.slice(5, 7)); return m >= k.fraMnd && m <= k.tilMnd; });
  const dritt = iSesong.filter(d => d.klasse === 'dritt'), fint = iSesong.filter(d => d.klasse === 'fint');
  if (dritt.length < k.minDagerPerKlasse || fint.length < k.minDagerPerKlasse) return [];
  const gyldige = new Set(iSesong.map(d => d.dag));
  return [...grupper(turer, t => t.p).values()].flatMap(t => {
    const ute = new Set(t.map(x => x.dag).filter(d => gyldige.has(d)));
    const d = dritt.filter(x => ute.has(x.dag)).length, f = fint.filter(x => ute.has(x.dag)).length;
    if (ute.size < k.minDagerUte || !f) return [];
    return [{ navn: t[0].navn, indeks: rund((d / dritt.length) / (f / fint.length), 2), drittSyklet: d, drittDager: dritt.length, fintSyklet: f, fintDager: fint.length, dagerUte: ute.size }];
  }).sort((a, b) => b.indeks - a.indeks || a.navn.localeCompare(b.navn, 'nb'));
}

/** Ryttere per dag i regn og opphold. Oppholdsdagene vektes likt som regndagene per måned, så årstiden ikke forklarer forskjellen. */
export function klubbIRegn(turer: Tur[], dager: Dagvaer[], k: Konfig['vaer']['klubb']): Vaerresultat['klubb'] {
  const ryttere = new Map([...grupper(turer, t => t.dag)].map(([d, t]) => [d, new Set(t.map(x => x.p)).size]));
  const n = (l: Dagvaer[]) => snitt(l.map(d => ryttere.get(d.dag) ?? 0));
  let regn = 0, tort = 0, vekt = 0, torre = 0;
  for (const l of grupper(dager.filter(d => d.nedbor !== null), d => d.dag.slice(0, 7)).values()) {
    const r = l.filter(d => d.nedbor! >= k.regnMm), t = l.filter(d => d.nedbor === 0);
    if (r.length < k.minDagerPerMnd || t.length < k.minDagerPerMnd) continue;
    regn += n(r) * r.length; tort += n(t) * r.length; vekt += r.length; torre += t.length;
  }
  if (!vekt || !tort) return null;
  return { regn: rund(regn / vekt, 1), tort: rund(tort / vekt, 1), prosentFaerre: Math.round(100 * (1 - regn / tort)), regndager: vekt, torreDager: torre };
}

export function lagVaer(alle: Tur[], arkiv: Vaerarkiv, fra: string, til: string, k: Konfig) {
  const hjem = [k.hjemsted.lat, k.hjemsted.lng];
  const medSted = alle.filter(t => startsted(t.a));
  const turer = medSted.filter(t => avstandKm(hjem, startsted(t.a)!) <= k.hjemsted.radiusKm);
  const vaer = turer.map(t => ({ t, v: turvaer(t, arkiv, k.vaer) }));
  const dager = dagerMellom(fra, til).map(d => dagvaer(d, arkiv, k));
  const rang = rangerFasthet(turer, dager, k.vaer.rangering);
  const ekstrem = (f: (v: Turvaer) => number | null, d: number): Kuriosum | null => {
    const l = vaer.filter(x => !x.t.privat && f(x.v) !== null).map(x => ({ t: x.t, y: rund(f(x.v)!, d) }));
    if (!l.length) return null;
    const best = Math.max(...l.map(x => x.y)), treff = l.filter(x => x.y === best);
    return { navn: [...new Set(treff.filter(x => x.t.dag === treff[0].t.dag).map(x => x.t.navn))], verdi: best, dato: treff[0].t.dag };
  };
  const kaldest = ekstrem(v => v.temp === null ? null : -v.temp, 1), vaatest = ekstrem(v => v.nedbor, 1), vindigst = ekstrem(v => v.vind, 1);
  const antall = (x: Klasse) => vaer.filter(y => y.v.klasse === x).length;
  const avst = (e: Element) => { const l = vaer.flatMap(x => x.v.avstander[e] ?? []).sort((a, b) => a - b); return l.length ? { median: rund(l[l.length >> 1], 1), maks: rund(l.at(-1)!, 1) } : null; };
  const ut: Vaerresultat = {
    sted: k.hjemsted.navn, grenser: k.vaer.dag, klubb: klubbIRegn(turer, dager, k.vaer.klubb),
    allvaer: rang.length < 2 ? [] : rang.filter(r => r.indeks === rang[0].indeks),
    finvaer: rang.length < 2 || rang[0].indeks === rang.at(-1)!.indeks ? [] : rang.filter(r => r.indeks === rang.at(-1)!.indeks),
    kuriosa: kaldest && vaatest && vindigst ? { kaldest: { ...kaldest, verdi: -kaldest.verdi || 0 }, vaatest, vindigst } : null,
  };
  return {
    ut, rang,
    kontroll: {
      turer: alle.length, utenStartsted: alle.length - medSted.length, utenforHjemsted: medSted.length - turer.length, naerHjemsted: turer.length,
      dritt: antall('dritt'), fint: antall('fint'), greit: antall('greit'), ukjent: antall('ukjent'),
      medData: Object.fromEntries((['nedbor', 'temp', 'vind'] as const).map(e => [e, vaer.filter(x => x.v[e] !== null).length])), retning: arkiv.retning,
      dager: Object.fromEntries((['dritt', 'greit', 'fint', 'ukjent'] as const).map(x => [x, dager.filter(d => d.klasse === x).length])),
      avstandKm: { nedbor: avst('nedbor'), temp: avst('temp'), vind: avst('vind') },
    },
  };
}
