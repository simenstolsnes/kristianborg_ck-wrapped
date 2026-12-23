import type { FrostRad, Historikk, Konfig, Medlemmer, RaaMedlem, RaaSegment, Segmentvei, Stasjon, Tur, Wrapped } from './typer.ts';
import { velgTurer } from './turer.ts';
import { grupper, lagTopplister, maaltMaks, pristurer, rund, sum } from './topplister.ts';
import { lagKudos } from './kudos.ts';
import { lengsteFellestur } from './felles.ts';
import { lagVaer, turvaer, Vaerarkiv } from './vaer.ts';
import { lagKudosmodell, lagPlott } from './kudosmodell.ts';
import { lagVarmekart } from './varmekart.ts';
import { lagUtvikling } from './historikk.ts';
import { lagTrening } from './trening.ts';
import { lagSacalobra } from './sacalobra.ts';
import { DOGN } from './tid.ts';

export interface Inndata { raa: RaaMedlem[]; medlemmer: Medlemmer; konfig: Konfig; stasjoner: Stasjon[]; observasjoner: FrostRad[]; syntetisk: boolean; naa: string; historikk?: Historikk[]; segment?: { raa: RaaSegment[]; vei: Segmentvei | null } }

export function beregn({ raa, medlemmer, konfig: k, stasjoner, observasjoner, syntetisk, naa, historikk = [], segment }: Inndata) {
  const { turer, kontroll } = velgTurer(raa, medlemmer, k);
  if (!turer.length) throw new Error('Ingen turer å regne på. Sjekk at medlemmer.json har noen med «med»: true, og at data er hentet.');
  const til = k.periode.til && k.periode.til < naa.slice(0, 10) ? k.periode.til : naa.slice(0, 10);
  const { klubbfart, lister } = lagTopplister(turer, k);
  const pris = pristurer(turer, k.priser);
  const kudos = lagKudos(turer, raa, medlemmer, k.snitt.minTurer);
  const felles = lengsteFellestur(turer, k.fellestur);
  const arkiv = stasjoner.length ? new Vaerarkiv(stasjoner, observasjoner) : null, vaer = arkiv ? lagVaer(turer, arkiv, k.periode.fra, til, k) : null;
  const modell = lagKudosmodell(turer, k, t => arkiv && turvaer(t, arkiv, k.vaer));
  const utvikling = lagUtvikling(turer, raa, historikk, medlemmer, k.aar, til);
  const sacalobra = lagSacalobra(segment?.raa ?? [], segment?.vei ?? null, medlemmer, k, til);
  const varmekart = lagVarmekart(turer, k.varmekart);
  const km = sum(turer, t => t.km), hm = sum(turer, t => t.hm);
  const private_ = turer.filter(t => t.privat).length, medKj = turer.filter(t => (t.a.kilojoules ?? 0) > 0);
  // Kroppen er rundt 24 % effektiv og 1 kcal er 4,184 kJ. Da blir forbrente kcal omtrent lik kJ i pedalene.
  const kcal = sum(medKj, t => t.a.kilojoules!);
  const wrapped: Wrapped = {
    meta: { klubb: k.klubb, aar: k.aar, syntetisk, generert: naa, fra: k.periode.fra, til, medlemmer: Object.values(medlemmer).filter(m => m.med).length, ryttere: new Set(turer.map(t => t.p)).size, navn: [...new Set(turer.map(t => t.navn))].sort((a, b) => a.localeCompare(b, 'nb')) },
    sum: { km: Math.round(km), hoydemeter: Math.round(hm), turer: turer.length, timer: Math.round(sum(turer, t => t.a.moving_time) / 3600), kudos: kudos.total, jorda: rund(km / 40075, 1), everest: rund(hm / 8849, 1) },
    maaneder: Array.from({ length: 12 }, (_, i) => Math.round(sum(turer.filter(t => t.mnd === i + 1), t => t.km))),
    klokka: klokka(turer), lopet: lopet(turer, k.periode.fra, til), topplister: lister, klubbfart,
    private: { turer: private_, andel: Math.round(100 * private_ / turer.length) },
    hamburgere: { antall: Math.round(kcal / k.hamburgerKcal), kcal: Math.round(kcal), turer: medKj.length },
    kudos: kudos.ut, kudosplott: lagPlott(turer, medlemmer), kudosmodell: modell.ut, utvikling: utvikling.ut, trening: lagTrening(raa, historikk, medlemmer, k, utvikling.kontroll.til), sacalobra: sacalobra.ut, fellestur: felles.tur, vaer: vaer?.ut ?? null, varmekart: varmekart.ut,
  };
  const wattfeil = [...grupper(turer, t => t.p).values()].flatMap(t => maaltMaks(t, k.watt).feil).map(t => ({ navn: t.navn, dag: t.dag, watt: t.a.max_watts! }));
  return { wrapped, kontroll: { turer: kontroll, wattfeil, priser: { med: pris.length, private: pris.filter(t => t.privat).length, pendling: k.priser.utelatPendling ? turer.filter(t => t.a.commute).length : 0 }, kudos: kudos.kontroll, kudosfunn: modell.funn, felles: felles.kontroll, utvikling: utvikling.kontroll, sacalobra: sacalobra.kontroll, varmekart: varmekart.kontroll, vaer: vaer?.kontroll ?? null, vaerfasthet: vaer?.rang ?? [] } };
}
export type Kontroll = ReturnType<typeof beregn>['kontroll'];

/** Timer på døgnet, og tretimersvinduet med flest starter. */
export function klokka(turer: Tur[]): Wrapped['klokka'] {
  const timer = Array.from({ length: 24 }, (_, i) => turer.filter(t => t.time === i).length);
  let fra = 0, best = -1;
  for (let i = 0; i <= 21; i++) { const s = timer[i] + timer[i + 1] + timer[i + 2]; if (s > best) { best = s; fra = i; } }
  return { timer, fra, til: fra + 3, andel: Math.round(100 * best / turer.length) };
}

/** Kilometer hittil, uke for uke, for alle som har vært blant de ti beste minst én uke. Siste punkt er sluttresultatet. */
export function lopet(turer: Tur[], fra: string, til: string): Wrapped['lopet'] {
  const datoer: string[] = [];
  for (let t = Date.parse(fra) + 6 * DOGN; t < Date.parse(til); t += 7 * DOGN) datoer.push(new Date(t).toISOString().slice(0, 10));
  datoer.push(til);
  const siste = turer.reduce((s, t) => t.dag > s ? t.dag : s, til); // Turer nær midnatt i en annen tidssone.
  const alle = [...grupper(turer, t => t.p).values()].map(t => ({
    navn: t[0].navn, plass: 0,
    km: datoer.map((d, i) => Math.round(sum(t.filter(x => x.dag <= (i === datoer.length - 1 ? siste : d)), x => x.km))),
  })).sort((a, b) => b.km.at(-1)! - a.km.at(-1)! || a.navn.localeCompare(b.navn, 'nb'));
  const inne = new Set(datoer.flatMap((_, i) => alle.filter(r => r.km[i] > 0).sort((a, b) => b.km[i] - a.km[i]).slice(0, 10)));
  const ryttere = alle.filter(r => inne.has(r));
  ryttere.forEach(r => { r.plass = 1 + ryttere.findIndex(x => x.km.at(-1) === r.km.at(-1)); });
  return { datoer, ryttere };
}
