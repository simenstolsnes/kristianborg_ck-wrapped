import type { Wrapped } from '../../src/typer.ts';
import { F, nf, type Ctx, type Side } from '../ramme.ts';

type Modell = NonNullable<Wrapped['kudosmodell']>;
const klem = (x: number) => Math.min(1, Math.max(0, x)), myk = (x: number) => 1 - (1 - klem(x)) ** 3;

/**
 * Tegneflate som er skarp på alle skjermer. tegn får framdriften for hvert steg, 0–1, og kalles bare mens noe beveger seg.
 * tider er sekunder per steg. Steg 0 starter av seg selv.
 */
export function flate(c: Ctx, sel: string, tider: number[], tegn: (g: CanvasRenderingContext2D, del: number[]) => void) {
  const e = c.q<HTMLCanvasElement>(sel), g = e.getContext('2d')!, del = tider.map(() => 0), start: (number | null)[] = tider.map(() => null); let f = 0, naa = 0, ferdig = false;
  const mal = () => { const ny = Math.min(2.4, Math.max(1, document.querySelector('#scene')!.getBoundingClientRect().width / 1600 * devicePixelRatio)); if (ny === f) return false; f = ny; e.width = 1600 * f; e.height = 900 * f; return true; };
  const vis = () => { if (!f) mal(); g.setTransform(f, 0, 0, f, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, 1600, 900); tegn(g, del); };
  start[0] = .35; // Flaten lages ved første tegning, så selve sidebyttet ikke må vente på den.
  if (c.rolig) del[0] = 1;
  const endret = () => { if (!e.isConnected) removeEventListener('resize', endret); else if (mal()) vis(); }; addEventListener('resize', endret);
  c.steg(0, () => { del[0] = 1; vis(); });
  for (let n = 1; n < tider.length; n++) c.steg(n, straks => { for (let i = 0; i < n; i++) del[i] = 1; start[n] = naa; ferdig = false; if (straks) { del[n] = 1; vis(); } });
  if (c.rolig) vis();
  c.loop(t => { naa = t; if (ferdig) return; let igjen = false; start.forEach((s, i) => { if (s === null || del[i] === 1) return; del[i] = klem((t - s) / tider[i]); if (del[i] < 1) igjen = true; }); vis(); ferdig = !igjen; });
}

/* ---------- Kartet over alle prikkene ---------- */
const V = 440, H = 1400, TOPP = 262, RADH = 66;
type Skala = (v: number) => number;
/** Aksen dekker nesten alle prikkene. De få utenfor legges på kanten. */
const skala = (verdier: number[]): Skala => {
  const s = [...verdier].sort((a, b) => a - b), lo = Math.min(-200, s[Math.floor(s.length * .003)]) * 1.05, hi = Math.max(200, s[Math.floor(s.length * .997)]) * 1.05;
  return v => V + (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * (H - V);
};
/** Prikkene stables rundt en midtlinje, så bredden viser hvor mange turer som ligger der. */
function sverm(px: Skala, verdier: number[], midt: number, halv: number, r: number): number[][] {
  const bredde = r * 1.7, kol = new Map<number, number[]>(); verdier.forEach((v, i) => { const k = Math.round(px(v) / bredde); (kol.get(k) ?? kol.set(k, []).get(k)!).push(i); });
  const ut: number[][] = [], steg = Math.min(r * 1.7, 2 * halv / Math.max(...[...kol.values()].map(l => l.length)));
  for (const l of kol.values()) { l.forEach((i, n) => { ut[i] = [px(verdier[i]), midt + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * steg]; }); }
  return ut;
}
const SKALA = Array.from({ length: 10 }, (_, i) => { const a = [18, 128, 119], b = [255, 255, 255], t = (i / 9) ** 1.3; return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t))})`; });
let klar: { for: Modell; foer: Skala; etter: Skala; start: number[][]; rader: { p: number[][]; f: number[] }[]; prikk: HTMLCanvasElement[] } | null = null;
function forbered(m: Modell) {
  if (klar?.for === m) return klar;
  const verdier = m.rader.map(r => r.punkter.filter((_, k) => k % 2 === 0)), foer = skala(m.samlet), etter = skala(verdier.flat());
  const rader = m.rader.map((r, i) => ({ p: sverm(etter, verdier[i], TOPP + i * RADH, 30, 3.6), f: r.punkter.filter((_, k) => k % 2) }));
  const prikk = SKALA.map(f => { const k = document.createElement('canvas'); k.width = k.height = 16; const g = k.getContext('2d')!; g.fillStyle = f; g.beginPath(); g.arc(8, 8, 7.5, 0, 7); g.fill(); return k; });
  return klar = { for: m, foer, etter, start: sverm(foer, m.samlet, 500, 190, 5), rader, prikk };
}

const NAVN: Record<string, string> = {
  lengde: 'Lengde', hoydemeter: 'Høydemeter', fart: 'Fart', bilder: 'Bilder', klokka: 'Klokkeslett', ukedag: 'Ukedag', maaned: 'Tid på året', folge: 'Reisefølge', pause: 'Dager siden sist', rekorder: 'Strava-rekorder',
  tittellengde: 'Lang tittel', emoji: 'Emoji i tittelen', egentittel: 'Egen tittel', terreng: 'Grus og terreng', pendling: 'Pendling', borte: 'Langt hjemmefra', regn: 'Regn', temperatur: 'Temperatur', ritt: 'Ritt', stopp: 'Pauser underveis',
};
/** Hva mørk og hvit prikk betyr på hver rad. Vises når musen holdes over raden. */
const FARGER: Record<string, [string, string]> = {
  lengde: ['Kort tur', 'Lang tur'], hoydemeter: ['Få høydemeter', 'Mange høydemeter'], fart: ['Rolig tur', 'Rask tur'], bilder: ['Ingen bilder', 'Mange bilder'], klokka: ['Tidlig på dagen', 'Sent på dagen'], ukedag: ['Tidlig i uka', 'Helg'], maaned: ['Tidlig på året', 'Sent på året'],
  folge: ['Alene', 'Mange sammen'], pause: ['Kort tid siden sist', 'Lenge siden sist'], rekorder: ['Få rekorder', 'Mange rekorder'], tittellengde: ['Kort tittel', 'Lang tittel'], emoji: ['Uten emoji', 'Med emoji'], egentittel: ['Standardnavn fra Strava', 'Skrevet selv'], terreng: ['Landevei', 'Grus og terreng'],
  pendling: ['Vanlig tur', 'Merket som pendling'], borte: ['Nær Bergen', 'Langt hjemmefra'], regn: ['Tørt', 'Mye regn'], temperatur: ['Kaldt', 'Varmt'], ritt: ['Vanlig tur', 'Ritt'], stopp: ['Få pauser', 'Mange pauser'],
};
/** Spørsmål, svar når det gir flere kudos, svar når det gir færre, og tegning i 100 x 100. */
const strek = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
const kalender = strek('M16 26h68v58H16ZM16 44h68M34 14v18M66 14v18'), penn = strek('M18 82l6-22 44-44 16 16-44 44ZM58 26l16 16'), klokke = strek('M50 12a38 38 0 1 0 .1 0ZM50 28v24l16 10'), hjul = strek('M50 14a36 36 0 1 0 .1 0ZM50 40a10 10 0 1 0 .1 0ZM50 14v26M50 60v26M14 50h26M60 50h26');
const FUNN: Record<string, [string, string, string, string]> = {
  regn: ['Regnet det på turen?', 'Medlidenhet virker. En våt tur får flere kudos enn en tørr.', 'Ingen trøst å få. En våt tur får færre kudos enn en tørr.', strek('M28 52a16 16 0 0 1 4-31 22 22 0 0 1 41 6 13 13 0 0 1-1 25ZM32 66l-5 16M52 66l-5 16M72 66l-5 16')],
  maaned: ['Mars eller oktober?', 'Samme tur får flere kudos i mars enn i oktober.', 'Samme tur får færre kudos i mars enn i oktober.', kalender],
  egentittel: ['Skrev du tittelen selv?', 'En egen tittel slår «Morning Ride».', '«Morning Ride» slår en egen tittel.', penn],
  terreng: ['Grus og terreng?', 'Møkkete sykkel gir flere hjerter enn landeveien.', 'Møkkete sykkel gir færre hjerter enn landeveien.', hjul],
  fart: ['Rolig eller raskt?', 'Rolige turer får flere kudos enn raske.', 'Raske turer får flere kudos enn rolige.', klokke],
  tittellengde: ['Kort eller lang tittel?', 'Korte titler får flere kudos enn lange.', 'Lange titler får flere kudos enn korte.', penn],
  klokka: ['Morgen eller kveld?', 'Tidlig ute gir flere kudos enn etter jobb.', 'Etter jobb gir flere kudos enn tidlig ute.', klokke],
  ukedag: ['Søndag eller onsdag?', 'Søndagsturen får flere kudos enn onsdagsturen.', 'Onsdagsturen får flere kudos enn søndagsturen.', kalender],
  emoji: ['Emoji i tittelen?', 'En emoji gir flere kudos.', 'En emoji gir færre kudos.', penn],
  pause: ['En uke siden sist?', 'Følgerne har savnet deg.', 'Ute av syne, ute av sinn.', kalender],
  temperatur: ['Varmt eller kaldt?', 'Ingen poeng for å fryse. Samme tur får flere kudos i 18 grader enn i 2.', 'Det lønner seg å fryse. Samme tur får færre kudos i 18 grader enn i 2.', strek('M50 14a9 9 0 0 1 9 9v34a16 16 0 1 1-18 0V23a9 9 0 0 1 9-9ZM50 40v26')],
  bilder: ['Ett bilde eller ingen?', 'Samme tur får flere kudos med ett bilde enn uten.', 'Samme tur får færre kudos med ett bilde enn uten.', strek('M14 32h18l8-12h20l8 12h18v50H14ZM50 42a14 14 0 1 0 .1 0Z')],
  pendling: ['Til og fra jobb?', 'Pendling får flere kudos enn andre turer.', 'Pendling får færre kudos enn andre turer.', klokke],
  rekorder: ['Mange Strava-rekorder?', 'Tjue rekorder gir flere kudos enn ingen.', 'Tjue rekorder gir færre kudos enn ingen.', strek('M30 16h40v22a20 20 0 0 1-40 0ZM30 24H16q0 18 16 20M70 24h14q0 18-16 20M50 58v16M34 84h32')],
};
const UTEN: Record<string, string> = { emoji: 'emoji i tittelen', klokka: 'klokkeslettet', pause: 'hvor lenge siden sist', temperatur: 'temperaturen', rekorder: 'Strava-rekorder', fart: 'farten', ukedag: 'ukedagen' };

export const kudosmodell: Side[] = [{
  id: 'kudosplott', tema: 'mint', kanVises: d => !!d.kudosplott,
  html: ({ d }) => {
    const p = d.kudosplott!, ved = (km: number) => p.linje.reduce((a, b) => Math.abs(b[0] - km) < Math.abs(a[0] - km) ? b : a), kort = ved(30), lang = ved(100), nok = Math.abs(kort[0] - 30) < 8 && Math.abs(lang[0] - 100) < 8;
    const ord = Math.abs(p.r) >= .5 ? 'Tydelig' : Math.abs(p.r) >= .25 ? 'Merkbar' : 'Svak';
    return `<canvas class="fyll" id="kplott" role="img" aria-label="Hver tur etter lengde og kudos per 100 følgere"></canvas><h2 class="inn">Lønner det seg å sykle langt?</h2><p class="abs" style="left:80px;top:194px;font-size:26px;font-weight:600">Kudos per 100 følgere</p><p class="abs" style="left:160px;width:930px;top:822px;font-size:26px;font-weight:600;text-align:center">Kilometer</p>
      <div class="abs" data-steg="1" style="left:1170px;right:80px;top:250px">${nok ? `<div class="stor" style="font-size:150px;color:var(--p)">${nf(lang[1] / kort[1], 1)}×</div><p class="under" style="font-size:34px">så mange kudos på 100 km som på 30 km.</p>` : ''}<div class="stor" style="font-size:100px;color:var(--p);margin-top:44px">r = ${nf(p.r, 2)}</div><p class="liten">${ord} sammenheng mellom lengde og kudos.</p></div><p class="kred" style="left:auto;right:80px">Uten private turer og turer som ikke fikk kudos.</p>`;
  },
  start(c) {
    const { punkter: P, linje: L } = c.d.kudosplott!, xm = Math.ceil(Math.max(...P.map(p => p[0])) / 50) * 50, ym = Math.ceil(Math.max(...P.map(p => p[1])) / 10) * 10, x = (v: number) => 160 + v / xm * 930, y = (v: number) => 770 - v / ym * 530;
    flate(c, '#kplott', [2.2, 1.6], (g, [inn, linje]) => {
      g.font = '500 26px Barlow,sans-serif'; g.fillStyle = F.natt; g.lineWidth = 1.5; g.textBaseline = 'middle';
      for (let v = 0; v <= ym; v += ym > 60 ? 20 : 10) { g.strokeStyle = v ? '#03211f26' : F.natt; g.beginPath(); g.moveTo(160, y(v)); g.lineTo(1090, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(nf(v), 146, y(v)); }
      g.textAlign = 'center'; for (let v = 0; v <= xm; v += 50) g.fillText(nf(v), x(v), 796);
     
      // Prikkene dukker opp fra korte til lange turer, og faller på plass ovenfra.
      g.fillStyle = F.p; for (const [km, k] of P) { const f = myk((inn * 1.35 - km / xm) / .35); if (!f) continue; g.globalAlpha = .42 * f; g.beginPath(); g.arc(x(km), y(k) - (1 - f) * 60, 5, 0, 7); g.fill(); }
      if (!linje) return;
      const n = Math.max(2, Math.ceil(linje * L.length)), l = L.slice(0, n);
      g.globalAlpha = .28; g.fillStyle = F.natt; g.beginPath(); l.forEach((p, i) => i ? g.lineTo(x(p[0]), y(p[3])) : g.moveTo(x(p[0]), y(p[3]))); [...l].reverse().forEach(p => g.lineTo(x(p[0]), y(p[2]))); g.fill();
      g.globalAlpha = 1; g.strokeStyle = F.s; g.lineWidth = 8; g.lineJoin = g.lineCap = 'round'; g.beginPath(); l.forEach((p, i) => i ? g.lineTo(x(p[0]), y(p[1])) : g.moveTo(x(p[0]), y(p[1]))); g.stroke();
      if (linje === 1) { g.font = '600 26px Barlow,sans-serif'; g.fillStyle = F.natt; g.textAlign = 'right'; g.fillText('Linje: snitt. Felt: halvparten av turene.', 1090, 212); }
    });
  },
}, {
  id: 'kudosmodell', tema: 'natt', kanVises: d => !!d.kudosmodell,
  html: ({ d }) => {
    const m = d.kudosmodell!; forbered(m);
    return `<style>#krader>div{position:absolute!important;height:${RADH}px;display:flex;align-items:center;font-size:31px;font-weight:600}#krader>.kr{left:60px;right:60px;border-radius:12px;pointer-events:none}#krader.vist>.kr{pointer-events:auto}#krader>.kr:hover{background:#ffffff14;z-index:2}.kinfo{position:absolute;left:20px;padding:14px 22px;border-radius:12px;background:var(--mint);color:var(--natt);font-size:28px;line-height:1.45;white-space:nowrap;pointer-events:none;display:none;box-shadow:0 8px 24px #0008}.kr:hover .kinfo{display:block}.kinfo i{display:inline-block;width:20px;height:20px;border-radius:50%;margin-right:14px;vertical-align:-1px;border:2px solid var(--natt)}</style><canvas class="fyll" id="ksverm" role="img" aria-label="Hvor mye hver faktor trekker kudos opp eller ned"></canvas>
      <h2 class="inn">Hva gir egentlig kudos?</h2>
      <p class="under inn" style="--d:1;font-size:32px;margin-top:8px">En modell har lært av ${nf(m.turer)} turer. Hver prikk er én tur.</p>
      <div id="krader" class="fyll" data-steg="1">${m.rader.map((r, i) => `<div style="left:80px;top:${TOPP + i * RADH - RADH / 2}px">${NAVN[r.id] ?? r.id}</div><div style="right:80px;top:${TOPP + i * RADH - RADH / 2}px;font:800 44px 'Barlow Condensed',sans-serif">${nf(r.andel)} %</div>`).join('')}${m.rader.map((r, i) => { const f = FARGER[r.id]; return f ? `<div class="kr" style="top:${TOPP + i * RADH - RADH / 2}px"><div class="kinfo" style="${i < m.rader.length / 2 ? 'top' : 'bottom'}:${RADH + 4}px">${f.map((t, k) => `<div><i style="background:${SKALA[9 * k]}"></i>${t}</div>`).join('')}</div></div>` : ''; }).join('')}</div>
      <p class="kred" data-steg="1">Prosenten viser hvor mye faktoren betyr. Modellen forklarer ${nf(m.treff)} % av variasjonen på turer den ikke har sett.</p>`;
  },
  start(c) {
    const { start, rader, prikk, foer, etter } = forbered(c.d.kudosmodell!), midt = foer(0);
    flate(c, '#ksverm', [1.8, 3], (g, [inn, ut]) => {
      const bunn = TOPP + rader.length * RADH - 20;
      g.font = '500 26px Barlow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      // Aksen zoomer inn når prikkene fordeler seg på radene.
      const z = myk(ut * 3 - .4), px: Skala = v => foer(v) + (etter(v) - foer(v)) * z; let sist = -999;
      for (const p of [-90, -80, -70, -50, -25, 0, 25, 50, 100, 150, 200]) {
        const v = 1000 * Math.log(1 + p / 100), x = px(v); if (p && (x < V + 4 || x > H - 4) || p > 0 && x - sist < 105 || p < 0 && px(0) - x < 130 || p < 0 && x - sist < 105 || p === 25 && px(405) - x < 105 && px(405) < H - 4) continue; sist = x;
        g.strokeStyle = p ? '#ffffff22' : '#ffffffaa'; g.lineWidth = p ? 1.5 : 2.5; g.beginPath(); g.moveTo(x, 232); g.lineTo(x, bunn); g.stroke(); g.fillStyle = '#ffffffd0'; g.fillText(p ? `${p > 0 ? '+' : '−'}${Math.abs(p)} %` : 'Som vanlig', x, bunn + 24);
      }
      if (ut < 1) { // Først ligger hver tur ett sted: summen av alt som trekker opp og ned.
        g.globalAlpha = (1 - myk(ut * 4)) * myk(inn * 2); g.font = '600 32px Barlow,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText('Færre kudos enn rytteren pleier', midt - 40, 262); g.textAlign = 'left'; g.fillText('Flere', midt + 40, 262);
      }
      if (!ut) { start.forEach(([x, y], i) => { const f = myk(inn * 1.6 - (i * 37 % 100) / 160); if (!f) return; g.globalAlpha = .85 * f; g.drawImage(prikk[4], midt + (x - midt) * f - 5, 500 + (y - 500) * f - 5, 10, 10); }); return; }
      rader.forEach(({ p, f }, r) => {
        const k = klem((ut * 3 - r * .22) / 1.3), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2, s = 5 - 1.4 * e; g.globalAlpha = r ? .25 + .6 * e : .85;
        p.forEach(([x, y], i) => { const a = start[i]; g.drawImage(prikk[k < .3 ? 4 : f[i]], a[0] + (x - a[0]) * e - s, a[1] + (y - a[1]) * e - s, 2 * s, 2 * s); });
      });
      g.globalAlpha = klem(ut * 4 - 3); const gr = g.createLinearGradient(1180, 0, 1400, 0); SKALA.forEach((f, i) => gr.addColorStop(i / 9, f)); g.fillStyle = gr; g.beginPath(); g.roundRect(1180, 190, 220, 14, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '600 26px Barlow,sans-serif'; g.textAlign = 'right'; g.fillText('Lite', 1166, 196); g.textAlign = 'left'; g.fillText('Mye', 1414, 196);
    });
  },
}, {
  id: 'kudosfunn', tema: 'dyp', kanVises: d => (d.kudosmodell?.overraskelser.filter(o => FUNN[o.id]).length ?? 0) > 0,
  html: ({ d }) => {
    const m = d.kudosmodell!, l = m.overraskelser.filter(o => FUNN[o.id]), uten = m.uten.map(u => UTEN[u]).filter(Boolean);
    return `<style>#kfunn{display:grid;grid-template-columns:repeat(${l.length},1fr);gap:32px;margin-top:36px;max-width:${l.length * 500}px}#kfunn>div{height:512px;border-radius:20px;background:var(--natt);padding:36px 32px;display:flex;flex-direction:column}#kfunn svg{width:92px;color:var(--mel)}#kfunn h3{font-size:50px;margin:20px 0 12px;height:96px}</style>
      <h2 class="inn">${l.length === 1 ? 'En overraskelse' : `${['', '', 'To', 'Tre'][l.length]} overraskelser`} om kudos</h2>
      <div id="kfunn">${l.map((o, i) => { const [q, opp, ned, ikon] = FUNN[o.id]; return `<div class="inn" style="--d:${i + 1}"><svg viewBox="0 0 100 100">${ikon}</svg><h3>${q}</h3><div data-steg="${i + 1}"><div class="stor" style="font-size:130px">${o.prosent > 0 ? '+' : '−'}${nf(Math.abs(o.prosent))} %</div><p class="liten" style="margin-top:12px">${o.prosent > 0 ? opp : ned}</p></div></div>`; }).join('')}</div>
      ${uten.length ? `<p class="under" data-steg="${l.length}" style="font-size:34px;margin-top:22px">Betyr nesten ingenting: ${uten.join(' og ')}.</p>` : ''}
      <p class="kred">Modellen bytter én ting om gangen og holder resten likt. Det er sammenhenger, ikke bevis.</p>`;
  },
}];
