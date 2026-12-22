import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { jsonfiler, les, skriv } from './fil.ts';
import { lesRaa, type Oppsett } from './hent.ts';
import { hemmelig } from './nokler.ts';
import { avstandKm } from './tid.ts';
import { startsted, velgTurer } from './turer.ts';
import type { FrostRad, Medlemmer, Stasjon } from './typer.ts';
import { DOGNNEDBOR, ELEMENT, type Element } from './vaer.ts';

const ELEMENTER = Object.keys(ELEMENT) as Element[], PER_PUNKT = 3, DOGN = 86_400_000;
interface Serie { sourceId: string; elementId: string; timeResolution?: string; validFrom?: string; validTo?: string | null }
/** Én fil per stasjon, kvartal og oppløsning. */
interface Bit { til: string; rader: FrostRad[] }

/** Leser observasjonene, både våre egne biter og testdataene. */
export const lesObservasjoner = (mappe: string): FrostRad[] => jsonfiler(mappe).flatMap(f => { const b = les<Bit | FrostRad[]>(f); return Array.isArray(b) ? b : b.rader; });

function klient(o: Oppsett) {
  const fil = join(o.rot, '.env'), id = existsSync(fil) ? hemmelig(parseEnv(readFileSync(fil, 'utf8').replace(/^\uFEFF/, '')).FROST_ID?.trim() || undefined) : undefined;
  if (!id) throw new Error('Mangler FROST_ID i .env.');
  const Authorization = `Basic ${hemmelig(Buffer.from(`${id}:`).toString('base64'))}`;
  const teller = { kall: 0 };
  /** Tom liste betyr at Frost ikke har data for det vi spurte om. */
  const hent = async <T>(sti: string, q: Record<string, string>): Promise<T[]> => {
    const url = `${o.konfig.frost.api}/${sti}/v0.jsonld?${Object.entries(q).map(([a, b]) => `${a}=${encodeURIComponent(b)}`).join('&')}`, ut: T[] = [];
    for (let neste: string | undefined = url, i = 0; neste;) {
      if (teller.kall++) await o.m.vent(1100); // Frost ber om høyst ett kall i sekundet.
      let r: Response | null = null;
      try { r = await fetch(neste, { headers: { Authorization }, redirect: 'error', signal: AbortSignal.timeout(90_000) }); } catch { /* Prøv igjen. */ }
      if (r?.status === 404 || r?.status === 412) return ut;
      if (r?.status === 401 || r?.status === 403) throw new Error('Frost godtok ikke FROST_ID.');
      if (r?.ok) {
        const j = await r.json().catch(() => null) as { data?: T[]; nextLink?: string } | null;
        if (Array.isArray(j?.data)) {
          ut.push(...j.data); i = 0;
          neste = j.nextLink; if (neste && new URL(neste).origin !== new URL(url).origin) throw new Error('Frost viste til en ukjent adresse.');
          continue;
        }
      }
      if (r && r.status < 500 && r.status !== 429 && !r.ok) throw new Error(`Frost avviste spørringen (${r.status}).`);
      if (++i > 4) throw new Error(r ? `Frost svarer ikke som ventet (${r.status}). Prøv igjen senere.` : 'Fikk ikke kontakt med Frost.');
      const s = Number(r?.headers.get('Retry-After')); await o.m.vent(Math.min(s > 0 ? s : 5 * 2 ** i, 300) * 1000);
    }
    return ut;
  };
  return { hent, teller };
}

/** Henter været. Frost får bare stasjons-ID-er og hele kvartaler, aldri steder eller tidspunkter for turer. */
export async function hentVaer(o: Oppsett): Promise<void> {
  const { konfig: k } = o, h = k.hjemsted, mappe = join(o.data, 'raw', 'vaer'), hjem = [h.lat, h.lng], naa = o.m.naa(), { hent, teller } = klient(o);
  const medlemsfil = join(o.rot, 'medlemmer.json');
  if (!existsSync(medlemsfil)) throw new Error('Fant ikke medlemmer.json.');
  const turer = velgTurer(lesRaa(join(o.data, 'raw'), naa, false).raa, les<Medlemmer>(medlemsfil), k).turer;
  const punkter = [{ pos: hjem, moh: [h.moh, h.moh] as [number, number] | null }, ...turer.flatMap(t => {
    const pos = startsted(t.a); if (!pos || avstandKm(hjem, pos) > h.radiusKm) return [];
    return [{ pos, moh: t.a.elev_low !== undefined && t.a.elev_high !== undefined ? [t.a.elev_low, t.a.elev_high] as [number, number] : null }];
  })];
  o.logg(`${punkter.length - 1} av ${turer.length} turer startet ved ${h.navn}.`);

  const stasjonsfil = join(mappe, 'stasjoner.json');
  let stasjoner = existsSync(stasjonsfil) ? les<Stasjon[]>(stasjonsfil) : [];
  if (!stasjoner.length) {
    o.logg('Henter stasjonslisten.');
    stasjoner = (await hent<Stasjon>('sources', { types: 'SensorSystem', country: 'NO', fields: 'id,name,masl,geometry' })).filter(s => s.geometry?.coordinates?.length === 2)
      .map(s => ({ id: s.id, name: s.name, masl: s.masl, geometry: { coordinates: s.geometry.coordinates } }));
    if (!stasjoner.length) throw new Error('Frost ga en tom stasjonsliste.');
    skriv(stasjonsfil, stasjoner);
  }
  const maks = (e: Element) => e === 'nedbor' ? k.vaer.maksKmNedbor : k.vaer.maksKmTempVind;
  const naer = stasjoner.map(s => ({ s, pos: [s.geometry.coordinates[1], s.geometry.coordinates[0]] })).filter(x => avstandKm(hjem, x.pos) <= h.radiusKm + Math.max(...ELEMENTER.map(maks)));
  if (!naer.length) throw new Error(`Fant ingen stasjoner nær ${h.navn}.`);

  // Hvilke av dem har faktisk timesdata i perioden?
  const fra = k.periode.fra, slutt = Math.min(naa, k.periode.til ? Date.parse(k.periode.til) + 2 * DOGN : Infinity), til = new Date(Math.floor(slutt / 3_600_000 + 1) * 3_600_000).toISOString().slice(0, 16) + 'Z';
  const start = new Date(Date.parse(fra) - DOGN).toISOString().slice(0, 10), serier: Serie[] = [];
  for (let i = 0; i < naer.length; i += 50) serier.push(...await hent<Serie>('observations/availableTimeSeries', { sources: naer.slice(i, i + 50).map(x => x.s.id).join(','), elements: ELEMENTER.map(e => ELEMENT[e]).join(','), referencetime: `${start}/${til.slice(0, 10)}` }));
  const opplosning = new Map<string, string>();
  for (const s of serier) {
    const [id, sensor = '0'] = s.sourceId.split(':'), e = ELEMENTER.find(x => ELEMENT[x] === s.elementId), n = `${id}|${e}`;
    if (sensor !== '0' || !e || !['PT1H', 'PT10M'].includes(s.timeResolution ?? '')) continue;
    if (opplosning.get(n) !== 'PT1H') opplosning.set(n, s.timeResolution!); // Timesserien er minst, så den foretrekkes.
  }
  const valgt = new Set<string>();
  for (const e of ELEMENTER) {
    const med = naer.filter(x => opplosning.has(`${x.s.id}|${e}`));
    for (const { pos, moh } of punkter) {
      med.map(x => ({ x, km: avstandKm(pos, x.pos) })).filter(({ x, km }) => km <= maks(e) && (e !== 'temp' || !moh || x.s.masl === undefined || (x.s.masl >= moh[0] - k.vaer.maksHoydeforskjell && x.s.masl <= moh[1] + k.vaer.maksHoydeforskjell)))
        .sort((a, b) => a.km - b.km).slice(0, PER_PUNKT).forEach(({ x }) => valgt.add(`${x.s.id}|${e}`));
    }
    if (![...valgt].some(v => v.endsWith(`|${e}`))) o.logg(`NB: Fant ingen stasjon med timesdata for ${e} nær ${h.navn}.`);
  }

  const jobber = new Map<string, { id: string; opp: string; el: Element[] }>();
  for (const v of valgt) { const [id, e] = v.split('|') as [string, Element], opp = opplosning.get(v)!, j = jobber.get(id + opp) ?? { id, opp, el: [] }; j.el.push(e); jobber.set(id + opp, j); }
  const kvartaler: [string, string][] = [];
  for (let d = new Date(Date.UTC(+start.slice(0, 4), Math.floor((+start.slice(5, 7) - 1) / 3) * 3, 1)); d.toISOString() < til;) {
    const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, 1)), a = d.toISOString().slice(0, 10), b = n.toISOString().slice(0, 10);
    kvartaler.push([a < start ? start : a, b < til ? b : til]); d = n;
  }
  const obs = join(mappe, 'observasjoner'), ferdig = (f: string, t: string) => { try { return les<Bit>(f).til >= t; } catch { return false; } };
  const lagre = (f: string, t: string, rader: FrostRad[]) => skriv(f, { til: t, rader: rader.filter(r => /T\d\d:00:00/.test(r.referenceTime)).map(r => ({
    sourceId: r.sourceId, referenceTime: r.referenceTime, observations: r.observations.map(x => ({ elementId: x.elementId, value: x.value, qualityCode: x.qualityCode, timeOffset: x.timeOffset })) })) });
  const mangler = [...jobber.values()].flatMap(j => kvartaler.map(([a, b]) => ({ ...j, a, b, fil: join(obs, `${j.id}_${j.opp}_${j.el.sort().join('-')}_${a}.json`) }))).filter(x => !ferdig(x.fil, x.b));
  o.logg(`Bruker ${new Set([...jobber.values()].map(j => j.id)).size} stasjoner. Henter ${mangler.length} perioder, omtrent ${Math.max(1, Math.ceil(mangler.length * 2 / 60))} minutter.`);
  for (const x of mangler) lagre(x.fil, x.b, await hent<FrostRad>('observations', { sources: x.id, referencetime: `${x.a}/${x.b}`, elements: x.el.map(e => ELEMENT[e]).join(','), timeresolutions: x.opp, timeoffsets: 'default', levels: 'default' }));

  // Døgnsummene brukes bare til å kontrollere om timesnedbøren gjelder timen før eller etter tidsstempelet.
  const regn = [...valgt].filter(v => v.endsWith('|nedbor')).map(v => v.split('|')[0]).sort(), dognfil = join(obs, 'dognsummer.json');
  if (regn.length && !ferdig(dognfil, til.slice(0, 10))) lagre(dognfil, til.slice(0, 10), await hent<FrostRad>('observations', { sources: regn.join(','), referencetime: `${start}/${til.slice(0, 10)}`, elements: DOGNNEDBOR, timeresolutions: 'P1D', timeoffsets: 'PT6H' }));
  o.logg(`Ferdig etter ${teller.kall} kall. Kjør beregn, og se på værdelen i kontrollrapporten.`);
}
