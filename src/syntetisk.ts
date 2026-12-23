import type { Aktivitet, FrostRad, Konfig, Kudosgiver, Medlemmer, RaaMedlem, Stasjon, Historikk, RaaSegment, Segmentvei } from './typer.ts';
import { ELEMENT } from './vaer.ts';
import { DOGN, TIME, oslo, osloTilUtc } from './tid.ts';
import { tilfeldig } from './tilfeldig.ts';
import { kodLinje } from './varmekart.ts';

// Navn, form (turer per dag i godvær), regnvilje, fart, klatreglede, watt, følgere, andel private
const FOLK: [string, string, number, number, number, number, number, number | null, number][] = [
  ['SUNNIVA', 'Sunniva Testad', .62, .85, 28.5, 13, 212, 240, .02],
  ['EIRIK', 'Eirik Prøvestad', .60, .35, 29.4, 11, 238, 190, .05],
  ['INGRID', 'Ingrid Eksempelsen', .52, .7, 27.2, 17, 0, 310, 0],
  ['JONAS', 'Jonas Maximilian Prøve-Eksempelstad', .50, .2, 31.6, 10, 271, 150, .12],
  ['MARTE', 'Marte Dummedal', .46, .95, 25.9, 12, 189, 420, .01],
  ['HAAKON', 'Håkon Testvåg', .44, .5, 30.8, 9, 296, 95, .22],
  ['KARI_N', 'Kari Nedrelid', .36, .6, 25.1, 12, 0, 130, 0],
  ['KARI_NY', 'Kari Nybø', .34, .45, 26.3, 11, 176, 88, .04],
  ['NORA', 'Nora Fiktiv', .33, .3, 27.8, 14, 0, 205, .08],
  ['LIVE', 'Live Tenkt', .30, .55, 24.2, 15, 0, 77, 0],
  ['OYVIND', 'Øyvind Aas Oppdiktet', .28, .15, 28.9, 10, 251, 160, .35],
  ['PETRA', 'Petra Mønster', .24, .4, 23.7, 12, 0, null, 0],
  ['ASLAK', 'Åslak Ø', .20, .8, 26.0, 13, 224, 61, 0],
  ['TROND', 'Trond Prøvedal', .15, .5, 22.5, 9, 0, 112, .5],
  ['HVILE', 'Hans Hviledag', 0, 0, 25, 10, 0, 50, 0],
  ['UTENFOR', 'Ulla Utelatt', .5, .5, 35, 20, 320, 100, .1],
];
export const SYNTETISKE_STASJONER: Stasjon[] = [
  { id: 'SN99001', name: 'Test sentrum', masl: 12, geometry: { coordinates: [5.333, 60.383] } },
  { id: 'SN99002', name: 'Test flyplass', masl: 48, geometry: { coordinates: [5.227, 60.289] } },
  { id: 'SN99003', name: 'Test fjell', masl: 605, geometry: { coordinates: [5.387, 60.378] } },
  { id: 'SN99004', name: 'Test langt unna', masl: 90, geometry: { coordinates: [6.4, 60.63] } },
];
const TEMP = [2, 2, 4, 7, 11, 14, 16, 15.5, 12.5, 9, 5, 2.5];

export function lagSyntetisk(konfig: Konfig, til: string) {
  const r = tilfeldig(2026), N = (m: number, s: number) => m + s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const fra = Date.parse(konfig.periode.fra) - DOGN, slutt = Date.parse(til) + DOGN;

  // Vær: dager i regn eller opphold, med treghet fra dag til dag.
  const observasjoner = new Map<string, FrostRad[]>(SYNTETISKE_STASJONER.map(s => [s.id, []]));
  const dagregn = new Map<string, number>(), dagtemp = new Map<string, number>();
  let vaat = true;
  for (let d = fra; d < slutt; d += DOGN) {
    vaat = r() < (vaat ? .68 : .38);
    const mnd = new Date(d).getUTCMonth(), t0 = N(TEMP[mnd] + (vaat ? -1 : 1.5), 2.2), v0 = Math.max(.8, N(vaat ? 6 : 3, 1.6)), styrke = vaat ? .3 + 1.1 * r() : 0;
    const dag = new Date(d).toISOString().slice(0, 10); let mm = 0;
    for (let h = 0; h < 24; h++) {
      const regn = vaat && r() < .55 ? Math.round(styrke * 2 * r() * 10) / 10 : 0; mm += regn;
      for (const s of SYNTETISKE_STASJONER) {
        if (s.id === 'SN99001' && r() < .012) continue; // Hull i serien.
        const o: FrostRad['observations'] = [
          { elementId: ELEMENT.temp, value: Math.round((t0 + 2.5 * Math.sin((h - 8) / 24 * 2 * Math.PI) - s.masl! * .0065) * 10) / 10, qualityCode: 0 },
          { elementId: ELEMENT.vind, value: Math.round(Math.max(0, N(v0 * (s.masl! > 500 ? 1.8 : 1), .7)) * 10) / 10, qualityCode: r() < .002 ? 7 : 0 },
        ];
        // Flyplassen mangler nedbør i mars, som en ekte stasjon kan gjøre.
        if (!(s.id === 'SN99002' && mnd === 2)) o.push({ elementId: ELEMENT.nedbor, value: regn || (r() < .5 ? -1 : 0), qualityCode: 0 });
        observasjoner.get(s.id)!.push({ sourceId: `${s.id}:0`, referenceTime: new Date(d + h * TIME).toISOString(), observations: o });
      }
    }
    dagregn.set(dag, mm); dagtemp.set(dag, t0);
  }

  let id = 9_000_000_000;
  const medlemmer: Medlemmer = {}, raa = new Map<string, RaaMedlem>();
  FOLK.forEach(([p, navn, , , , , , folgere], i) => {
    medlemmer[p] = { navn, med: p !== 'UTENFOR', folgere };
    raa.set(p, { prefiks: p, utoverId: 1000 + i, hentet: `${til}T12:00:00Z`, aktiviteter: [], kudos: {} });
  });
  const lag = (f: typeof FOLK[number], dag: string, time: number, min: number, km: number, sted: number[] | null, egne: Partial<Aktivitet> = {}): Aktivitet => {
    const start = osloTilUtc(dag, time) + min * 60_000, kmt = Math.max(14, N(f[4] - (km < 25 ? 1.5 : 0), 1.3)), sek = Math.round(km / kmt * 3600);
    const lokal = oslo(start), watt = f[6] ? Math.round(N(f[6], 14)) : 0;
    const a: Aktivitet = {
      id: ++id, name: 'Testtur', distance: Math.round(km * 10000) / 10, moving_time: sek, elapsed_time: Math.round(sek * (1.05 + .25 * r())),
      total_elevation_gain: Math.round(km * Math.max(3, N(f[5], 3))), elev_low: 5, elev_high: Math.round(100 + 300 * r()),
      type: 'Ride', sport_type: 'Ride', start_date: new Date(start).toISOString().replace('.000', ''),
      start_date_local: `${lokal.dag}T${String(lokal.time).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`,
      start_latlng: sted ?? [], map: { summary_polyline: 'syntetisk' }, trainer: false, commute: false, manual: false, private: r() < f[8],
      kudos_count: 0, comment_count: 0, athlete_count: 1, total_photo_count: r() < .28 ? 1 + Math.floor(4 * r()) : 0,
      average_speed: km * 1000 / sek, max_speed: Math.max(kmt + 6, N(48 + f[5] * .8, 5)) / 3.6,
      ...(watt ? { average_watts: watt, max_watts: Math.round(watt * (2.6 + 1.9 * r())), device_watts: true } : { average_watts: Math.round(kmt * 5.6), device_watts: false }),
      kilojoules: Math.round((watt || kmt * 5.6) * sek / 1000), ...egne,
    };
    return a;
  };
  const hjemme = () => [60.391 + N(0, .02), 5.322 + N(0, .03)];
  const legg = (p: string, a: Aktivitet) => { raa.get(p)!.aktiviteter.push(a); return a; };

  for (let d = Date.parse(konfig.periode.fra); d <= Date.parse(til); d += DOGN) {
    const dag = new Date(d).toISOString().slice(0, 10), uke = new Date(d).getUTCDay(), helg = uke === 0 || uke === 6;
    const vaer = (dagregn.get(dag)! > 2 ? 0 : 1), sesong = [.35, .4, .6, .85, 1.1, 1.15, 1, 1.15, 1, .7, .5, .35][new Date(d).getUTCMonth()];
    for (const f of FOLK) {
      if (r() > f[2] * sesong * (vaer ? 1 : .25 + .75 * f[3])) continue;
      const time = helg ? 9 + Math.floor(5 * r()) : r() < .15 ? 6 : r() < .12 ? 7 : 16 + Math.floor(3.4 * r());
      const u = r(), type = u < .1 ? 'GravelRide' : u < .17 ? 'MountainBikeRide' : u < .19 ? 'EBikeRide' : u < .24 ? 'VirtualRide' : 'Ride';
      const km = Math.max(6, helg ? N(68, 26) : N(34, 13));
      const v = r();
      legg(f[0], lag(f, dag, time, Math.floor(60 * r()), km, v < .04 ? null : v < .09 ? [43.6 + N(0, .02), 3.9] : hjemme(), {
        sport_type: type, type: type.includes('Virtual') ? 'VirtualRide' : 'Ride', commute: !helg && r() < .1,
        ...(type === 'VirtualRide' ? { trainer: true, start_latlng: [] } : {}),
      }));
    }
    // Onsdagstrening og én storslagen langtur.
    const lang = dag === '2026-06-13';
    if ((uke === 3 && sesong > .8 && vaer) || lang) {
      const med = FOLK.filter(f => f[2] && f[0] !== 'UTENFOR' && r() < (lang ? .75 : f[2])), km = lang ? 187 : N(58, 6), sted = [60.36, 5.35];
      if (med.length > 1) med.forEach((f, i) => legg(f[0], lag(f, dag, lang ? 8 : 18, i % 7, km * (1 + N(0, .008)), [sted[0] + N(0, .0006), sted[1] + N(0, .0008)], { athlete_count: med.length, private: false, total_photo_count: 3 })));
    }
  }

  // Treningsleirer og turer andre steder.
  const LEIR: [number[], string, string[], number][] = [[[39.72, 2.91], '2026-04-06', ['SUNNIVA', 'EIRIK', 'JONAS', 'HAAKON', 'MARTE'], 7], [[59.95, 10.7], '2026-05-14', ['INGRID', 'LIVE', 'JONAS'], 4], [[58.17, 7.96], '2026-07-13', ['KARI_N', 'NORA', 'OYVIND'], 5]];
  for (const [sted, dag0, folk, dager] of LEIR) for (const p of folk) for (let i = 0; i < dager; i++) {
    const f = FOLK.find(x => x[0] === p)!; legg(p, lag(f, new Date(Date.parse(dag0) + i * DOGN).toISOString().slice(0, 10), 10, Math.floor(60 * r()), Math.max(20, N(70, 20)), [sted[0] + N(0, .004), sted[1] + N(0, .006)]));
  }

  // Særtilfellene beregningene må tåle.
  const F = (p: string) => FOLK.find(f => f[0] === p)!;
  for (const p of ['SUNNIVA', 'JONAS']) legg(p, lag(F(p), '2026-08-15', 7, 3, 242.4, [59.9, 10.7], { private: false })); // Uavgjort lengste tur.
  const kopi = raa.get('EIRIK')!.aktiviteter.filter(a => a.distance > 40000).slice(3, 6);
  for (const a of kopi) legg('EIRIK', { ...a, id: ++id, distance: a.distance * 1.01, start_date: new Date(Date.parse(a.start_date) + 90_000).toISOString(), device_watts: false, kudos_count: 0, name: 'Dublett' });
  legg('NORA', lag(F('NORA'), '2026-05-20', 17, 5, 41, hjemme(), { max_speed: 61, name: 'GPS-hopp' }));
  legg('LIVE', lag(F('LIVE'), '2026-07-02', 17, 5, 30, hjemme(), { max_speed: 23.5, total_elevation_gain: 40, name: 'GPS-hopp på flata' }));
  legg('TROND', lag(F('TROND'), '2026-07-05', 12, 0, 64, hjemme(), { moving_time: 3000, elapsed_time: 3100, name: 'Glemte å stoppe klokka i bilen' }));
  legg('HAAKON', lag(F('HAAKON'), '2026-02-10', 19, 0, 35, null, { map: { summary_polyline: '' }, total_elevation_gain: 0, name: 'Rulle merket som ute' }));
  legg('PETRA', lag(F('PETRA'), '2026-04-10', 17, 0, 35, null, { map: null, total_elevation_gain: 420, manual: true, name: 'Skrevet inn for hånd' }));
  legg('MARTE', lag(F('MARTE'), '2026-06-20', 17, 0, 9, hjemme(), { sport_type: 'Run', type: 'Run', name: 'Løpetur' }));

  // Rutelinjer: hvert sted har noen faste runder, så de samme veiene brukes om igjen. Egen tilfeldighet, så resten av testdataene ikke endres.
  const NAV = [[60.391, 5.35], [39.72, 2.91], [59.93, 10.7], [58.2, 7.96], [43.6, 3.9]], q = tilfeldig(77);
  const runder = NAV.map(() => Array.from({ length: 14 }, () => {
    const retning = q() * 6.28, stor = 3 + 9 * q() ** 1.3, n = 60; let hopp = 0;
    return Array.from({ length: n + 1 }, (_, i) => { const v = i / n * 2 * Math.PI, f = Math.sin(v / 2); hopp = hopp * .8 + (q() - .5) * .9 * f; const x = stor * (1 - Math.cos(v)) * .8 + hopp, y = stor * .75 * Math.sin(v) + hopp; return [x * Math.cos(retning) - y * Math.sin(retning), x * Math.sin(retning) + y * Math.cos(retning)]; });
  }));
  for (const m of raa.values()) for (const a of m.aktiviteter) {
    const s = a.start_latlng; if (a.map?.summary_polyline !== 'syntetisk') continue;
    if (s?.length !== 2) { a.map.summary_polyline = a.trainer ? '' : 'x'; continue; }
    const i = NAV.map((v, j) => [Math.hypot(v[0] - s[0], (v[1] - s[1]) / 2), j]).sort((x, y) => x[0] - y[0])[0][1], [la, lo] = NAV[i], kx = 111.32 * Math.cos(la * Math.PI / 180);
    a.map.summary_polyline = kodLinje([[s[0], s[1]], ...runder[i][Math.floor(14 * q() ** 1.7)].map(([x, y]): [number, number] => [la + (y + (q() - .5) * .04) / 110.9, lo + (x + (q() - .5) * .04) / kx]), [s[0], s[1]]]);
  }

  // Kudos: flere følgere, lengre turer og bilder gir flere.
  const givere: Kudosgiver[] = FOLK.map(f => { const n = f[1].split(' '); return { firstname: n.slice(0, -1).join(' '), lastname: n.at(-1)![0] + '.' }; });
  const giverlyst = FOLK.map(() => .15 + .6 * r()), z = tilfeldig(99);
  for (const f of FOLK) for (const a of raa.get(f[0])!.aktiviteter) {
    if (a.private || a.name === 'Dublett') continue;
    const intern = givere.filter((_, i) => FOLK[i][0] !== f[0] && r() < giverlyst[i]);
    const egen = z() < .4; a.tittel = { tegn: 8 + Math.floor(30 * z() ** 2), emoji: z() < .08, egen }; a.achievement_count = Math.floor(20 * z() ** 3); a.workout_type = z() < .02 ? 11 : 10;
    const andre = Math.max(0, Math.round((f[7] ?? 90) * (.02 + a.distance / 1000 * .0009) * (a.total_photo_count ? 1.35 : 1) * (egen ? 1.35 : 1) * (a.start_date < '2026-06' ? 1.25 : 1) * (a.sport_type === 'Ride' ? 1 : .7) + N(0, 2)));
    a.kudos_count = intern.length + andre; a.comment_count = r() < .3 ? 1 + Math.floor(3 * r()) : 0;
    raa.get(f[0])!.kudos![a.id] = [...intern, ...Array.from({ length: andre }, () => ({ firstname: 'Ekstern', lastname: 'X.' }))];
  }
  // Annen trening i år, og tid per idrett i fjor.
  const v = tilfeldig(55), ANNET: [string, number, number][] = [['Run', 34, 22], ['WeightTraining', 30, 12], ['NordicSki', 14, 17], ['Hike', 10, 9], ['Walk', 12, 8], ['Swim', 5, 7], ['VirtualRide', 9, 14], ['Padel', 8, 0], ['Yoga', 2, 3], ['Kitesurf', 1, 1]], tider = new Map<string, Record<string, Record<string, number>>>();
  [...raa.values()].forEach((m, i) => {
    const mal = m.aktiviteter[0], tid: Record<string, Record<string, number>> = { SykkelUte: {} }; if (!mal) return;
    ANNET.forEach(([type, naa, foer], j) => {
      for (let n = 0; n < Math.round(naa * (.5 + v())); n++) { const dag = new Date(Date.UTC(konfig.aar, 0, 1 + Math.floor(v() * 354), 5, n % 9)).toISOString().slice(0, 19) + 'Z'; m.aktiviteter.push({ ...mal, id: 9e9 + i * 1e5 + j * 1e3 + n, name: 'Annet', sport_type: type, type, distance: 0, moving_time: Math.round(1800 + 3600 * v()), total_elevation_gain: 0, start_date: dag, start_date_local: dag, start_latlng: [], map: { summary_polyline: null }, kudos_count: 0, commute: false, private: false, kilojoules: undefined }); }
      const s = type === 'VirtualRide' ? 'SykkelInne' : type; tid[s] = {}; for (let n = 0; n < Math.round(foer * (.5 + v())); n++) tid[s][new Date(Date.UTC(konfig.aar - 1, 0, 1 + Math.floor(v() * 354))).toISOString().slice(0, 10)] = Math.round(1800 + 3600 * v());
    });
    for (const a of m.aktiviteter) if (konfig.typer.includes(a.sport_type)) { const d = `${konfig.aar - 1}${a.start_date_local.slice(4, 10)}`; tid.SykkelUte[d] = (tid.SykkelUte[d] ?? 0) + Math.round(a.moving_time * (i % 3 ? 1.35 : .9)); }
    tider.set(m.prefiks, tid);
  });
  // Tidligere år: samme mønster som i år, med ulikt nivå. Noen kom til underveis, én er ny i år, og noen går opp mens andre går ned.
  const nivaa: Record<number, number> = { [konfig.aar - 3]: .72, [konfig.aar - 2]: .95, [konfig.aar - 1]: 1.16 }, h = tilfeldig(77);
  const historikk: Historikk[] = [...raa.values()].map((m, i) => {
    const dager: Record<string, number> = {}, aar = Object.keys(nivaa).map(Number);
    for (const a of m.aktiviteter) if (konfig.typer.includes(a.sport_type) && !a.trainer) for (const y of aar) if (i !== 9 && !(i % 7 === 6 && y < konfig.aar - 1)) { const dag = `${y}${a.start_date_local.slice(4, 10)}`; dager[dag] = (dager[dag] ?? 0) + Math.round(a.distance * nivaa[y] * (y === konfig.aar - 1 ? [.7, 1.5, 1, .85][i % 4] : 1) * (.8 + .4 * h())) / 1000; }
    if (i !== 9) for (const y of aar) dager[`${y}-12-29`] = 40;
    return { prefiks: m.prefiks, utoverId: m.utoverId, hentet: m.hentet, aar, dager, tid: tider.get(m.prefiks) ?? {} };
  });
  // Sa Calobra: en oppdiktet vei med svinger, og forsøk med og uten wattmåler.
  const w = tilfeldig(31), vei: Segmentvei = { hentet: `${til}T12:00:00Z`, avstand: [], hoyde: [], punkter: [] };
  for (let i = 0; i <= 360; i++) { const u = i / 360; vei.avstand.push(9400 * u); vei.hoyde.push(50 + 660 * u + 6 * Math.sin(u * 20)); vei.punkter.push([10 + .02 * u + .003 * Math.sin(u * 31), 20 + .024 * u + .004 * Math.cos(u * 23) - .004]); }
  const segment: RaaSegment[] = FOLK.filter(f => f[2]).map((f, i) => {
    const grunn = f[6] || 190 + 8 * i, turer: RaaSegment['turer'] = {}, sykkel = raa.get(f[0])!.aktiviteter.filter(a => /Ride$/.test(a.sport_type) && a.id > 9_000_000_000);
    for (const a of sykkel) { const x = grunn * (.75 + .5 * w()); turer[a.id] = { dag: a.start_date_local.slice(0, 10), watt: [1.36 * x, 1.17 * x, 1.09 * x, 1.03 * x] }; }
    const tid = Math.round(1850 + 95 * i + 60 * w()), iAar = i % 3 !== 2, dag = `${konfig.aar}-03-12`, topp = i % 5 === 0, forsok = [{ dag: `${konfig.aar - 1}-03-30`, tid: tid + (i % 2 ? -70 : 80), watt: i === 11 ? null : grunn * 1.25 }];
    if (iAar) { const watt = grunn * (topp ? 1.4 : 1.3); forsok.push({ dag, tid, watt: i === 4 ? null : watt }); if (i !== 4) turer[i] = { dag, watt: [1.05 * watt, 1.03 * watt, 1.01 * watt, watt] }; }
    if (i === 11) turer[i] = { dag: `${konfig.aar - 1}-04-10`, watt: [1.4 * grunn, 1.2 * grunn, 1.1 * grunn, null] };
    return { prefiks: f[0], utoverId: raa.get(f[0])!.utoverId, hentet: `${til}T12:00:00Z`, forsok, turer };
  });
  return { segment: { raa: segment, vei }, historikk, medlemmer, raa: [...raa.values()], stasjoner: SYNTETISKE_STASJONER, observasjoner };
}
