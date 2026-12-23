import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Historikk, Konfig, Medlemmer, RaaSegment, Segmentvei, Stasjon } from './src/typer.ts';
import { beregn } from './src/beregn.ts';
import { jsonfiler, les, skriv } from './src/fil.ts';
import { hentVaer, lesObservasjoner } from './src/frost.ts';
import { godkjenn, hent, HOLDBARHET, lesRaa, medLaas, rydd, sjekk, type Oppsett } from './src/hent.ts';
import { hentHistorikk } from './src/historikk.ts';
import { vask } from './src/nokler.ts';
import { lagRapport } from './src/rapport.ts';
import { hentSegment } from './src/segment.ts';
import { lagSyntetisk } from './src/syntetisk.ts';

const HJELP = `Bruk: node klubb.ts <kommando> [--syntetisk]

  sjekk                Test nøklene med ett Strava-kall per medlem
  godkjenn --medlem X  La et medlem logge inn i Strava og gi tilgang
  hent                 Hent alle medlemmer, og fortsett der forrige henting slapp
  historikk            Hent kilometer for de tre foregående årene og treningstid for i fjor
  sacalobra            Hent forsøkene på Sa Calobra og beste watt fra årets turer (etter hent)
  vaer                 Hent værdata fra Meteorologisk institutt (etter hent)
  beregn               Regn ut data/wrapped.json og data/kontrollrapport.md
  vis                  Start presentasjonen på http://localhost:5173
  rydd                 Slett Strava-data eldre enn sju dager
  syntetisk            Lag oppdiktede testdata i data/syntetisk/

  --medlem X           Bare ett medlem (sjekk, godkjenn, hent, historikk og sacalobra)
  --uten-kudos         Ikke hent hvem som ga kudos (hent)
  --paa-nytt           Hent aktivitetene på nytt (hent, historikk og sacalobra)
  --alt                Slett alle Strava-data, uansett alder (rydd)
  --syntetisk          Bruk testdataene i stedet for de ekte (beregn og vis)`;

const rot = import.meta.dirname;
const logg = (t: string) => console.log(vask(t));

async function kjor() {
  const { values: v, positionals: [kommando] } = parseArgs({ allowPositionals: true, options: { syntetisk: { type: 'boolean' }, medlem: { type: 'string' }, 'uten-kudos': { type: 'boolean' }, 'paa-nytt': { type: 'boolean' }, alt: { type: 'boolean' }, port: { type: 'string' } } });
  const konfig = les<Konfig>(join(rot, 'konfig.json'));
  const data = join(rot, 'data', v.syntetisk || kommando === 'syntetisk' ? 'syntetisk' : ''), raaMappe = join(data, 'raw');

  const o: Oppsett = { rot, data: join(rot, 'data'), konfig, logg, m: { adresser: konfig.strava, naa: Date.now, vent: ms => new Promise(f => setTimeout(f, ms)) } };
  if (v.syntetisk && ['sjekk', 'godkjenn', 'hent', 'historikk', 'sacalobra', 'vaer', 'rydd'].includes(kommando)) throw new Error('--syntetisk virker bare med beregn og vis.');

  if (kommando === 'sjekk') {
    if (!await medLaas(o.data, () => sjekk(o, v.medlem))) process.exitCode = 1;
  } else if (kommando === 'godkjenn') {
    if (!v.medlem) throw new Error('Skriv hvem som skal logge inn: node klubb.ts godkjenn --medlem X');
    await medLaas(o.data, () => godkjenn(o, v.medlem!));
  } else if (kommando === 'hent') {
    if (!await medLaas(o.data, () => hent(o, { medlem: v.medlem, utenKudos: v['uten-kudos'], paaNytt: v['paa-nytt'] }))) process.exitCode = 1;
  } else if (kommando === 'historikk') {
    if (!await medLaas(o.data, () => hentHistorikk(o, { medlem: v.medlem, paaNytt: v['paa-nytt'] }))) process.exitCode = 1;
  } else if (kommando === 'sacalobra') {
    if (!await medLaas(o.data, () => hentSegment(o, { medlem: v.medlem, paaNytt: v['paa-nytt'] }))) process.exitCode = 1;
  } else if (kommando === 'vaer') {
    await medLaas(join(o.data, 'raw', 'vaer'), () => hentVaer(o)); // Egen lås, så den kan gå samtidig med hent.
  } else if (kommando === 'rydd') {
    const s = await medLaas(o.data, async () => rydd(o, v.alt));
    logg(s.length ? `Slettet ${s.length} filer: ${s.join(', ')}` : 'Ingenting å slette.');
  } else if (kommando === 'syntetisk') {
    const s = lagSyntetisk(konfig, '2026-12-22');
    skriv(join(data, 'medlemmer.json'), s.medlemmer);
    for (const r of s.raa) skriv(join(raaMappe, 'strava', `${r.prefiks}.json`), r);
    for (const h of s.historikk) skriv(join(raaMappe, 'historikk', `${h.prefiks}.json`), h);
    for (const r of s.segment.raa) skriv(join(raaMappe, 'sacalobra', `${r.prefiks}.json`), r);
    skriv(join(raaMappe, 'segment', 'vei.json'), s.segment.vei);
    skriv(join(raaMappe, 'vaer', 'stasjoner.json'), s.stasjoner);
    for (const [id, rader] of s.observasjoner) skriv(join(raaMappe, 'vaer', 'observasjoner', `${id}.json`), rader);
    console.log(`Laget ${s.raa.length} oppdiktede medlemmer og ${s.raa.reduce((n, r) => n + r.aktiviteter.length, 0)} aktiviteter.`);
  } else if (kommando === 'beregn') {
    const medlemsfil = join(v.syntetisk ? data : rot, 'medlemmer.json');
    if (!existsSync(medlemsfil)) throw new Error('Fant ikke medlemmer.json.');
    const { raa, forGamle } = lesRaa(raaMappe, Date.now(), !!v.syntetisk);
    if (forGamle.length) throw new Error(`Dataene for ${forGamle.join(', ')} er eldre enn sju dager. Kjør rydd og hent på nytt.`);
    const historikk = jsonfiler(join(raaMappe, 'historikk')).map(f => les<Historikk>(f));
    if (!v.syntetisk && historikk.some(h => Date.now() - Date.parse(h.hentet) > HOLDBARHET)) throw new Error('Kilometerne fra tidligere år er eldre enn sju dager. Kjør rydd og historikk på nytt.');
    const veifil = join(raaMappe, 'segment', 'vei.json'), segment = { raa: jsonfiler(join(raaMappe, 'sacalobra')).map(f => les<RaaSegment>(f)), vei: existsSync(veifil) ? les<Segmentvei>(veifil) : null };
    if (!v.syntetisk && [...segment.raa, ...segment.vei ? [segment.vei] : []].some(h => Date.now() - Date.parse(h.hentet) > HOLDBARHET)) throw new Error('Dataene om Sa Calobra er eldre enn sju dager. Kjør rydd og sacalobra på nytt.');
    const stasjonsfil = join(raaMappe, 'vaer', 'stasjoner.json');
    const { wrapped, kontroll } = beregn({
      raa, medlemmer: les<Medlemmer>(medlemsfil), konfig,
      stasjoner: existsSync(stasjonsfil) ? les<Stasjon[]>(stasjonsfil) : [],
      observasjoner: lesObservasjoner(join(raaMappe, 'vaer', 'observasjoner')),
      historikk, segment, syntetisk: !!v.syntetisk, naa: v.syntetisk ? '2026-12-22T12:00:00Z' : new Date().toISOString(),
    });
    skriv(join(data, 'wrapped.json'), wrapped);
    skriv(join(data, 'kontrollrapport.md'), lagRapport(wrapped, kontroll, konfig.vaer.varselUkjentAndel));
    const vm = kontroll.varmekart;
    const kt = kontroll.turer;
    console.log(`Turer: ${wrapped.sum.turer} av ${kt.raa} aktiviteter teller. Ikke sykling: ${kt.andreAktiviteter}, elsykkel: ${kt.elsykkel}, utenfor perioden: ${kt.utenforPeriode}, innendørs: ${kt.innendorsMerket + kt.innendorsAntatt}, dubletter: ${kt.dubletter}, umulig fart: ${kt.forRaske.length}.`);
    const kp = kontroll.priser;
    console.log(`Fire priser: ${kp.med} turer, der ${kp.private} er private. Utelatt: ${kp.pendling} merket som pendling.`);
    const km = wrapped.kudosmodell;
    console.log(km ? `Kudosmodell: ${km.turer} turer, forklarer ${km.treff} % av variasjonen på turer den ikke har sett. Viktigst: ${km.rader.slice(0, 4).map(r => r.id).join(', ')}.` : 'Kudosmodell: vises ikke, for få turer eller for dårlig treff.');
    const uv = kontroll.utvikling;
    console.log(wrapped.utvikling ? `Utvikling: ${wrapped.utvikling.aar.length} år, alle regnet til og med samme dato (${uv.til}).` : `Utvikling: vises ikke, mangler tidligere år for ${uv.mangler.join(', ') || 'alle'}. Kjør historikk.`);
    console.log(wrapped.trening ? `Trening: ${wrapped.trening.idretter.length} idretter, i år mot i fjor.` : 'Trening: vises ikke, mangler tid per idrett. Kjør historikk.');
    const sc = kontroll.sacalobra;
    console.log(wrapped.sacalobra ? `Sa Calobra: ${sc.ryttere.length} ryttere${sc.mangler.length ? `, uten grunnlag: ${sc.mangler.join(', ')}` : ''}.` : 'Sa Calobra: vises ikke, for få ryttere. Kjør sacalobra.');
    console.log(`Heatmap: ${vm.medLinje} turer på kartet og ${vm.omraader.length} områder. Private: ${vm.private}, uten rutelinje: ${vm.utenLinje}. Faste områder uten nok turer: ${vm.mangler}.`);
    if (vm.omraader.length) console.log(`Utsnittene får med minst ${Math.round(100 * Math.min(...vm.omraader.map(o => o.naa)))} % av veiene som kan vises (${Math.round(100 * Math.min(...vm.omraader.map(o => o.foer)))} % uten utvidelse).`);
    console.log('Ferdig. Tallene ligger i wrapped.json, og kontrollrapport.md viser hva de bygger på.');
  } else if (kommando === 'vis') {
    const { startVisning } = await import('./src/server.ts');
    console.log(`Presentasjonen kjører på ${await startVisning(rot, data, Number(v.port ?? 5173))}. Trykk F for fullskjerm og Ctrl+C for å stoppe.`);
  } else console.log(HJELP);
}
kjor().catch((e: unknown) => { console.error(vask(`Feil: ${e instanceof Error ? e.message : 'ukjent'}`)); process.exitCode = 1; });
