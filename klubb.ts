import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Konfig, Medlemmer, Stasjon } from './src/typer.ts';
import { beregn } from './src/beregn.ts';
import { les, skriv } from './src/fil.ts';
import { hentVaer, lesObservasjoner } from './src/frost.ts';
import { godkjenn, hent, lesRaa, medLaas, rydd, sjekk, type Oppsett } from './src/hent.ts';
import { vask } from './src/nokler.ts';
import { lagRapport } from './src/rapport.ts';
import { lagSyntetisk } from './src/syntetisk.ts';

const HJELP = `Bruk: node klubb.ts <kommando> [--syntetisk]

  sjekk                Test nøklene med ett Strava-kall per medlem
  godkjenn --medlem X  La et medlem logge inn i Strava og gi tilgang
  hent                 Hent alle medlemmer, og fortsett der forrige henting slapp
  vaer                 Hent værdata fra Meteorologisk institutt (etter hent)
  beregn               Regn ut data/wrapped.json og data/kontrollrapport.md
  vis                  Start presentasjonen på http://localhost:5173
  rydd                 Slett Strava-data eldre enn sju dager
  syntetisk            Lag oppdiktede testdata i data/syntetisk/

  --medlem X           Bare ett medlem (sjekk, godkjenn og hent)
  --uten-kudos         Ikke hent hvem som ga kudos (hent)
  --paa-nytt           Hent aktivitetene på nytt (hent)
  --alt                Slett alle Strava-data, uansett alder (rydd)
  --syntetisk          Bruk testdataene i stedet for de ekte (beregn og vis)`;

const rot = import.meta.dirname;
const logg = (t: string) => console.log(vask(t));

async function kjor() {
  const { values: v, positionals: [kommando] } = parseArgs({ allowPositionals: true, options: { syntetisk: { type: 'boolean' }, medlem: { type: 'string' }, 'uten-kudos': { type: 'boolean' }, 'paa-nytt': { type: 'boolean' }, alt: { type: 'boolean' }, port: { type: 'string' } } });
  const konfig = les<Konfig>(join(rot, 'konfig.json'));
  const data = join(rot, 'data', v.syntetisk || kommando === 'syntetisk' ? 'syntetisk' : ''), raaMappe = join(data, 'raw');

  const o: Oppsett = { rot, data: join(rot, 'data'), konfig, logg, m: { adresser: konfig.strava, naa: Date.now, vent: ms => new Promise(f => setTimeout(f, ms)) } };
  if (v.syntetisk && ['sjekk', 'godkjenn', 'hent', 'vaer', 'rydd'].includes(kommando)) throw new Error('--syntetisk virker bare med beregn og vis.');

  if (kommando === 'sjekk') {
    if (!await medLaas(o.data, () => sjekk(o, v.medlem))) process.exitCode = 1;
  } else if (kommando === 'godkjenn') {
    if (!v.medlem) throw new Error('Skriv hvem som skal logge inn: node klubb.ts godkjenn --medlem X');
    await medLaas(o.data, () => godkjenn(o, v.medlem!));
  } else if (kommando === 'hent') {
    if (!await medLaas(o.data, () => hent(o, { medlem: v.medlem, utenKudos: v['uten-kudos'], paaNytt: v['paa-nytt'] }))) process.exitCode = 1;
  } else if (kommando === 'vaer') {
    await medLaas(join(o.data, 'raw', 'vaer'), () => hentVaer(o)); // Egen lås, så den kan gå samtidig med hent.
  } else if (kommando === 'rydd') {
    const s = await medLaas(o.data, async () => rydd(o, v.alt));
    logg(s.length ? `Slettet ${s.length} filer: ${s.join(', ')}` : 'Ingenting å slette.');
  } else if (kommando === 'syntetisk') {
    const s = lagSyntetisk(konfig, '2026-12-22');
    skriv(join(data, 'medlemmer.json'), s.medlemmer);
    for (const r of s.raa) skriv(join(raaMappe, 'strava', `${r.prefiks}.json`), r);
    skriv(join(raaMappe, 'vaer', 'stasjoner.json'), s.stasjoner);
    for (const [id, rader] of s.observasjoner) skriv(join(raaMappe, 'vaer', 'observasjoner', `${id}.json`), rader);
    console.log(`Laget ${s.raa.length} oppdiktede medlemmer og ${s.raa.reduce((n, r) => n + r.aktiviteter.length, 0)} aktiviteter.`);
  } else if (kommando === 'beregn') {
    const medlemsfil = join(v.syntetisk ? data : rot, 'medlemmer.json');
    if (!existsSync(medlemsfil)) throw new Error('Fant ikke medlemmer.json.');
    const { raa, forGamle } = lesRaa(raaMappe, Date.now(), !!v.syntetisk);
    if (forGamle.length) throw new Error(`Dataene for ${forGamle.join(', ')} er eldre enn sju dager. Kjør rydd og hent på nytt.`);
    const stasjonsfil = join(raaMappe, 'vaer', 'stasjoner.json');
    const { wrapped, kontroll } = beregn({
      raa, medlemmer: les<Medlemmer>(medlemsfil), konfig,
      stasjoner: existsSync(stasjonsfil) ? les<Stasjon[]>(stasjonsfil) : [],
      observasjoner: lesObservasjoner(join(raaMappe, 'vaer', 'observasjoner')),
      syntetisk: !!v.syntetisk, naa: v.syntetisk ? '2026-12-22T12:00:00Z' : new Date().toISOString(),
    });
    skriv(join(data, 'wrapped.json'), wrapped);
    skriv(join(data, 'kontrollrapport.md'), lagRapport(wrapped, kontroll, konfig.vaer.varselUkjentAndel));
    const vm = kontroll.varmekart;
    const kt = kontroll.turer;
    console.log(`Turer: ${wrapped.sum.turer} av ${kt.raa} aktiviteter teller. Ikke sykling: ${kt.andreAktiviteter}, utenfor perioden: ${kt.utenforPeriode}, innendørs: ${kt.innendorsMerket + kt.innendorsAntatt}, dubletter: ${kt.dubletter}, umulig fart: ${kt.forRaske.length}.`);
    console.log(`Heatmap: ${vm.medLinje} turer på kartet og ${vm.omraader.length} områder. Private: ${vm.private}, uten rutelinje: ${vm.utenLinje}. Faste områder uten nok turer: ${vm.mangler}.`);
    if (vm.omraader.length) console.log(`Utsnittene får med minst ${Math.round(100 * Math.min(...vm.omraader.map(o => o.naa)))} % av veiene som kan vises (${Math.round(100 * Math.min(...vm.omraader.map(o => o.foer)))} % uten utvidelse).`);
    console.log('Ferdig. Tallene ligger i wrapped.json, og kontrollrapport.md viser hva de bygger på.');
  } else if (kommando === 'vis') {
    const { startVisning } = await import('./src/server.ts');
    console.log(`Presentasjonen kjører på ${await startVisning(rot, data, Number(v.port ?? 5173))}. Trykk F for fullskjerm og Ctrl+C for å stoppe.`);
  } else console.log(HJELP);
}
kjor().catch((e: unknown) => { console.error(vask(`Feil: ${e instanceof Error ? e.message : 'ukjent'}`)); process.exitCode = 1; });
