import type { Wrapped } from './typer.ts';
import type { Kontroll } from './beregn.ts';
const nf = (n: number, d = 0) => n.toLocaleString('nb-NO', { maximumFractionDigits: d });

/** Kontrollrapport til menneskeøyne. Inneholder navn, men aldri startsted. */
export function lagRapport(w: Wrapped, k: Kontroll, varselAndel: number): string {
  const l: string[] = [`# Kontrollrapport ${w.meta.aar}${w.meta.syntetisk ? ' (EKSEMPELDATA)' : ''}`, '', `Periode ${w.meta.fra} til ${w.meta.til}. ${w.meta.ryttere} av ${w.meta.medlemmer} medlemmer har turer.`, ''];
  const t = k.turer;
  l.push('## Utvalg', '', '| | Antall |', '|---|---:|',
    ...([['Aktiviteter lest', t.raa], ['Ikke sykling', t.andreAktiviteter], ['Elsykkel', t.elsykkel], ['Utenfor perioden', t.utenforPeriode], ['Innendørs, merket', t.innendorsMerket], ['Innendørs, antatt (uten kart og høydemeter)', t.innendorsAntatt], ['Dubletter', t.dubletter], ['Fjernet for umulig snittfart', t.forRaske.length], ['**Turer som teller**', w.sum.turer], ['… av dem uten kart, men med høydemeter', t.utenKartMenMedHoydemeter]] as [string, number][]).map(([a, b]) => `| ${a} | ${nf(b)} |`), '');
  if (t.forRaske.length) l.push('### Fjernet helt', '', ...t.forRaske.map(x => `- ${x.navn}, ${x.dag}: ${nf(x.kmt, 1)} km/t i snitt`), '');
  if (t.toppfartFjernet.length) l.push('### Toppfart fjernet (turen teller ellers)', '', ...t.toppfartFjernet.map(x => `- ${x.navn}, ${x.dag}: ${nf(x.kmt, 1)} km/t, ${x.grunn}`), '');
  if (k.wattfeil.length) l.push('### Makswatt fjernet (turen teller ellers)', '', ...k.wattfeil.map(x => `- ${x.navn}, ${x.dag}: ${nf(x.watt)} watt, langt over rytterens andre turer`), '');
  const s = w.sum, rad = (a: string, b: string) => `| ${a} | ${b} |`, mnd = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'], kud = w.kudos, f = w.fellestur, vk = w.vaer?.klubb;
  l.push('## Tallene bak hver side', '', '| Side | Tall |', '|---|---|',
    rad('kilometer', `${nf(s.km)} km fra ${nf(s.turer)} turer. ${nf(s.km)} / 40 075 = ${nf(s.jorda, 1)} ganger rundt jorda`),
    rad('hoydemeter', `${nf(s.hoydemeter)} m / 8 849 = ${nf(s.everest, 1)} ganger Everest`),
    rad('maaneder', `${w.maaneder.map((x, i) => `${mnd[i]} ${nf(x)}`).join(', ')}. Sum ${nf(w.maaneder.reduce((a, b) => a + b, 0))} km`),
    rad('klokka', `${nf(w.klokka.andel)} % av turene startet kl. ${w.klokka.fra}–${w.klokka.til}. Per time fra kl. 0: ${w.klokka.timer.join(', ')}`),
    rad('varmekart', w.varmekart ? `${nf(w.varmekart.turer)} turer, se Heatmap under` : 'Vises ikke, mangler rutelinjer'),
    rad('klubbvaer', vk ? `${nf(vk.regn, 1)} ryttere per dag på ${vk.regndager} regndager, ${nf(vk.tort, 1)} på ${vk.torreDager} oppholdsdager: ${vk.prosentFaerre} % færre` : 'Vises ikke, for lite værdata'),
    rad('hamburgere', `${nf(w.hamburgere.kcal)} kcal fra ${nf(w.hamburgere.turer)} turer med energitall, delt på ${nf(w.hamburgere.antall ? w.hamburgere.kcal / w.hamburgere.antall : 0)} = ${nf(w.hamburgere.antall)}. ${nf(s.turer - w.hamburgere.turer)} turer mangler energitall`),
    rad('startnumre', `Listene flestTurer, lengsteTur, snittdistanse og fjellgeit under. Bygger på ${nf(k.priser.med)} turer, der ${nf(k.priser.private)} er private. Uten ${nf(k.priser.pendling)} merket som pendling`),
    rad('raskest', `Klubben samlet ${nf(w.klubbfart, 1)} km/t. Listen raskest under`), rad('toppfart', 'Listen toppfart under'),
    rad('watt', 'Listen snittwatt under'), rad('makswatt', 'Listen makswatt under'), rad('klatring', 'Listen klatring under'),
    rad('allvaer', w.vaer?.allvaer.length && w.vaer.finvaer.length ? 'Tabellen Værfasthet nederst' : 'Vises ikke, for lite værdata'),
    rad('private', `${nf(w.private.turer)} turer, ${nf(w.private.andel)} % av alle. Listen private under`),
    rad('kudosquiz', `${nf(s.kudos)} kudos`),
    rad('kudosanalyse', `${nf(kud.perTur, 1)} per tur. ${kud.klasser.map(x => `${x.navn}: ${nf(x.snitt, 1)} (${x.turer} turer)`).join(', ')}. Sammenheng med lengde: ${nf(kud.korrelasjon, 2)}`),
    rad('kudosplott', w.kudosplott ? `${nf(w.kudosplott.punkter.length)} turer, r = ${nf(w.kudosplott.r, 2)}` : 'Vises ikke, mangler følgertall'), rad('kudosmodell og kudosfunn', 'Se Kudosmodell under'),
    ...([['fikk flest', kud.fikk], ['flest per tur', kud.perTurListe], ['ga flest', kud.ga], ['per 100 følgere', kud.perFolger]] as const).map(([n, x]) => rad(`kudos, ${n}`, x ? x.rader.map(r => `${r.plass}. ${r.navn} ${nf(r.verdi, 1)}`).join(', ') : 'Vises ikke, mangler data')),
    rad('bildekudos', kud.bilde ? `Med bilde ${nf(kud.bilde.med, 1)} (${kud.bilde.turerMed} turer), uten ${nf(kud.bilde.uten, 1)} (${kud.bilde.turerUten} turer)` : 'Vises ikke, for få turer'),
    rad('fellestur', f ? `${f.dato}: ${nf(f.km)} km, ${nf(f.hoydemeter)} m, ${f.deltakere.join(', ')}` : 'Vises ikke, fant ingen bekreftet fellestur'),
    rad('lengst', 'Listen lengst under'), rad('utvikling', w.utvikling ? `Til og med ${w.utvikling.til.slice(3)}.${w.utvikling.til.slice(0, 2)}. hvert år: ${w.utvikling.aar.map(a => `${a.aar}: ${nf(a.km)} km (${a.ryttere} ryttere)`).join(', ')}` : `Vises ikke, mangler tidligere år for ${k.utvikling.mangler.join(', ')}`), rad('endring', w.utvikling?.personer.map(p => `${p.navn}: ${nf(p.km)} km${p.prosent === null ? '' : ` (${p.prosent} %)`}`).join(', ') ?? 'Vises ikke, mangler tidligere år'), rad('trening', w.trening ? `${nf(w.trening.foer)} timer i fjor, ${nf(w.trening.naa)} i år. ${w.trening.idretter.map(i => `${i.navn}: ${nf(i.foer)} → ${nf(i.naa)}`).join(', ')}` : 'Vises ikke, mangler tid per idrett. Kjør historikk'), rad('formtopp, sacalobra', w.sacalobra ? 'Se Sa Calobra under' : 'Vises ikke, for få ryttere. Kjør sacalobra'), rad('feltet', `${w.meta.ryttere} ryttere, ${nf(s.km)} km, ${nf(s.hoydemeter)} m, ${nf(s.turer)} turer, ${nf(s.timer)} timer`),
    rad('kuriosa', w.vaer?.kuriosa ? Object.entries(w.vaer.kuriosa).map(([n, x]) => `${n} ${nf(x.verdi, 1)} (${x.navn.join(', ')}, ${x.dato})`).join(', ') : 'Vises ikke, for lite værdata'), '');
  l.push('## Topplister', '');
  for (const [n, liste] of Object.entries(w.topplister)) l.push(`**${n}:** ${liste.rader.map(r => `${r.plass}. ${r.navn} ${nf(r.verdi, 1)}`).join(' · ') || 'ingen'}${liste.utelatt ? ` (+${liste.utelatt} delt)` : ''}`, '');
  const q = k.kudos;
  l.push('## Kudos', '', `Givere hentet for ${nf(q.turerMedGivere)} turer, mangler for ${nf(q.turerUtenGivere)}. Fra medlemmer: ${nf(q.fraMedlemmer)}. Fra andre: ${nf(q.fraAndre)}. Ikke talt fordi navnet er tvetydig: ${nf(q.tvetydige)}${q.tvetydigeNavn.length ? ` (${q.tvetydigeNavn.join(', ')})` : ''}.`, '');
  const km = w.kudosmodell;
  l.push('## Kudosmodell', '', km ? `${nf(km.turer)} turer. Forklarer ${km.treff} % av variasjonen på turer modellen ikke har sett. Viktigst: ${km.rader.map(r => `${r.id} ${r.andel} %`).join(', ')}.` : 'Vises ikke, for få turer eller for dårlig treff.', '');
  if (k.kudosfunn.length) l.push('Endring i kudos når bare én faktor byttes ut. «Stabil» er andelen omkamper med andre ryttere som ga samme retning.', '', '| Faktor | Endring | De fleste omkampene | Stabil |', '|---|---:|---:|---:|', ...k.kudosfunn.map(f => `| ${f.id} | ${f.prosent} % | ${f.fra} til ${f.til} % | ${Math.round(100 * f.stabil)} % |`), '');
  const sc = k.sacalobra, kl = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  l.push('## Sa Calobra', '', ...(sc.ryttere.length ? ['| Rytter | Kalibrert mot | Årets beste | Tid i toppform | Bom i prøven |', '|---|---|---|---|---:|', ...sc.ryttere.map(r => `| ${r.navn} | ${r.kilde} | ${r.topp} | ${kl(r.tid)}${r.faktisk ? ' (faktisk tid)' : ''} | ${r.bom === null ? '–' : `${r.bom} s`} |`)] : ['Ingen data.']), '', ...(sc.mangler.length ? [`Uten grunnlag: ${sc.mangler.join(', ')}.`, ''] : []));
  l.push('## Fellesturer', '', `${k.felles.grupper} grupper funnet, ${k.felles.bekreftet} bekreftet av athlete_count. Strava merker ${k.felles.stravaSierFelles} turer som felles, også med folk utenfor klubben.`, '');
  const vm = k.varmekart;
  l.push('## Heatmap', '', `${nf(vm.medLinje)} turer er med. ${nf(vm.private)} private turer er holdt utenfor, og ${nf(vm.utenLinje)} mangler rutelinje. ${nf(vm.utenfor)} startet utenfor alle områdene i kart/lag-kart.py.`, '');
  if (!vm.medLinje) l.push('> **NB:** Ingen rutelinjer. Kjør `node klubb.ts hent --paa-nytt`.', '');
  if (vm.omraader.length) l.push('| Område | Turer | Ryttere | Ruter vist | Ruter skjult fordi for få har syklet der |', '|---|---:|---:|---:|---:|', ...vm.omraader.map(o => `| ${o.navn} | ${nf(o.turer)} | ${o.ryttere} | ${nf(o.ruter)} | ${nf(o.skjult)} |`), '');
  l.push('## Vær', '');
  if (!k.vaer) l.push('Ingen værdata.');
  else {
    const v = k.vaer, andel = v.naerHjemsted ? v.ukjent / v.naerHjemsted : 1;
    if (andel > varselAndel) l.push(`> **NB:** Været er ukjent for ${nf(andel * 100)} % av turene. Vurder å slå av værsidene.`, '');
    l.push(`${v.naerHjemsted} turer startet ved hjemstedet, ${v.utenforHjemsted} andre steder og ${v.utenStartsted} uten startsted.`, '', `Værdata for turene ved hjemstedet: nedbør ${v.medData.nedbor}, temperatur ${v.medData.temp}, vind ${v.medData.vind} av ${v.naerHjemsted}.`, '', v.retning.kontrollert ? `Timesnedbøren er kontrollert mot ${v.retning.dogn} døgnsummer og gjelder timen ${v.retning.gjelder} tidsstempelet. Avvik per døgn: ${nf(v.retning.avvikFor, 2)} mm for timen før, ${nf(v.retning.avvikEtter, 2)} mm for timen etter.` : `Timesnedbøren er antatt å gjelde timen før tidsstempelet. Døgnsummene ga ikke noe klart svar (${v.retning.dogn} døgn).`, '', `Turer: ${v.dritt} drittvær, ${v.greit} helt greit, ${v.fint} fint, ${v.ukjent} ukjent.`, '', `Dager: ${Object.entries(v.dager).map(([a, b]) => `${b} ${a}`).join(', ')}.`, '', '| Avstand til stasjon | Median km | Maks km |', '|---|---:|---:|',
      ...Object.entries(v.avstandKm).map(([e, a]) => `| ${e} | ${a?.median ?? '–'} | ${a?.maks ?? '–'} |`), '', '| Værfasthet | Indeks | Drittværsdager | Finværsdager |', '|---|---:|---:|---:|',
      ...k.vaerfasthet.map(r => `| ${r.navn} | ${nf(r.indeks, 2)} | ${r.drittSyklet} av ${r.drittDager} | ${r.fintSyklet} av ${r.fintDager} |`));
  }
  return l.join('\n') + '\n';
}
