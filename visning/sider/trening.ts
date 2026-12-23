import type { Wrapped } from '../../src/typer.ts';
import { F, dato, nf, type Side } from '../ramme.ts';

type Trening = NonNullable<Wrapped['trening']>;
const tegn = (v: number) => v > 0 ? '+' : v < 0 ? '−' : '', ed = (v: number) => `${tegn(v)}${nf(Math.abs(v))}`;
/** Regnestykket for klubben: tapt sykkeltid, idretten som tettet mest, resten, og det som mangler. Bygger på de samme tallene som diagrammet. */
export function svar(t: Trening) {
  const l = t.idretter.map(i => ({ navn: i.navn, d: i.naa - i.foer })), total = t.naa - t.foer, sykkel = l.filter(i => FARGE[i.navn]).reduce((s, i) => s + i.d, 0), annet = total - sykkel;
  const topp = l.filter(i => !FARGE[i.navn] && i.navn !== 'Annet').reduce<{ navn: string; d: number } | null>((m, i) => i.d > (m?.d ?? 0) ? i : m, null), pst = sykkel < 0 ? Math.round(100 * annet / -sykkel) : 0, b = t.bytte;
  const mest = topp && topp.d >= annet / 2 ? `, mest takket være ${topp.navn.toLowerCase()}` : '';
  const [ord, tekst] = sykkel >= 0 ? ['Nei.', 'Vi brukte ikke mindre tid på sykkelen enn i fjor.'] : annet <= 0 ? ['Nei.', 'Annen trening tettet ikke noe av gapet etter sykkelen.']
    : [pst >= 75 ? 'Ja.' : pst >= 25 ? 'Delvis.' : 'Bare litt.', `Annen trening tettet ${pst >= 100 ? 'hele gapet' : `${pst} % av gapet`} etter sykkelen${mest}.`];
  const hvem = sykkel < 0 && annet > 0 && b.ryttere ? b.annet <= 0 ? `Ingenting av det kom fra de ${b.ryttere} som syklet mindre.` : b.annet < annet / 2 ? `Men de ${b.ryttere} som syklet mindre, sto bare for ${nf(b.annet)} av de ${nf(annet)} ekstra timene.` : `Det meste kom fra de ${b.ryttere} som syklet mindre.` : '';
  return { ord, tekst, hvem, sykkel, annet, total, topp, ovrig: annet - (topp?.d ?? 0), pst };
}
const TOPP = 292, HOYDE = 486, X1 = 80, X2 = 560, B = 110, FARGE: Record<string, string> = { Sykling: F.p };

export const trening: Side[] = [{
  id: 'trening', tema: 'mint', kanVises: d => !!d.trening,
  html: ({ d }) => {
    const t = d.trening!, l = t.idretter, skala = (HOYDE - 4 * (l.length - 1)) / Math.max(t.foer, t.naa), RAD = Math.min(58, 520 / l.length), pst = Math.round(100 * (t.naa / t.foer - 1));
    let a = TOPP, b = TOPP, n = 0; const deler = l.map(i => { const r = { ...i, a, ah: i.foer * skala, b, bh: i.naa * skala, f: FARGE[i.navn] ?? (n++ % 2 ? F.mel : '#fff') }; a += r.ah + 4; b += r.bh + 4; return r; });
    // Navnene står ved siden av sin del, men skyves fra hverandre når delene er tynne.
    const y = deler.map(r => r.b + r.bh / 2); for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], i ? y[i - 1] + RAD : TOPP + 14); for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], i === y.length - 1 ? 806 : y[i + 1] - RAD);
    const v = svar(t), gap = v.sykkel < 0 && v.annet > 0, prikk = `<i style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${F.s};margin-right:10px;vertical-align:3px"></i>`;
    const linje = (navn: string, tall: string, stil = '') => `<div style="display:flex;justify-content:space-between;align-items:baseline;line-height:44px;${stil}"><span>${navn}</span><b style="font:800 36px/44px 'Barlow Condensed',sans-serif">${tall} t</b></div>`;
    return `<style>#tnavn span{position:absolute;white-space:nowrap;font-size:28px;line-height:40px;font-weight:600}#tnavn b{font:800 34px/40px 'Barlow Condensed',sans-serif}</style>
      <h2 class="inn">Byttet vi ut sykkelen?</h2>
      ${[[X1, d.meta.aar - 1, t.foer], [X2, d.meta.aar, t.naa]].map(([x, aar, v], i) => `<div class="abs" ${i ? 'data-steg="1"' : ''} style="left:${x}px;top:206px;white-space:nowrap"><span style="font:800 40px/1 'Barlow Condensed',sans-serif">${aar}</span><div style="font-size:28px;font-weight:600">${nf(v)} timer</div></div>`).join('')}
      <svg class="fyll" viewBox="0 0 1600 900">${deler.map(r => `<path d="M${X1} ${r.a}h${B}v${r.ah}h${-B}Z" fill="${r.f}"/>`).join('')}</svg>
      <div class="fyll" data-steg="1"><svg class="fyll" id="tflyt" viewBox="0 0 1600 900">${deler.map((r, i) => { const s = X1 + B, e = X2, m = (s + e) / 2; return `<path d="M${s} ${r.a}C${m} ${r.a} ${m} ${r.b} ${e} ${r.b}V${r.b + r.bh}C${m} ${r.b + r.bh} ${m} ${r.a + r.ah} ${s} ${r.a + r.ah}Z" fill="${r.f}" opacity=".45"/><path d="M${e} ${r.b}h${B}v${r.bh}h${-B}Z" fill="${r.f}"/><path d="M${X2 + B + 5} ${r.b + r.bh / 2}L${X2 + B + 28} ${y[i]}" stroke="${F.natt}" stroke-width="1.5" opacity=".5"/>`; }).join('')}</svg></div>
      <div id="tnavn" class="fyll" data-steg="1">${deler.map((r, i) => `<span style="left:${X2 + B + 36}px;top:${y[i] - 20}px">${r.navn}</span><span style="left:930px;width:180px;top:${y[i] - 20}px;text-align:right">${r.navn === v.topp?.navn ? prikk : ''}<b>${ed(r.naa - r.foer)} t</b></span>`).join('')}</div>
      <div class="abs" data-steg="1" style="left:1180px;right:80px;top:200px;font-size:28px;font-weight:600"><div class="stor" style="font-size:96px;white-space:nowrap;color:var(--p)">${v.ord}</div><p style="line-height:1.3;margin-top:8px">${v.tekst}</p>
        ${gap ? `<div style="position:relative;height:34px;margin-top:20px;border:3px solid var(--natt);border-radius:8px;overflow:hidden"><div id="tgap" style="height:100%;width:${Math.min(100, v.pst)}%;background:var(--natt);transform-origin:left"></div></div>` : ''}
        <div style="margin-top:16px">${linje('Sykling', ed(v.sykkel))}${v.topp ? linje(prikk + v.topp.navn, ed(v.topp.d)) : ''}${linje('Øvrig trening', ed(v.ovrig))}${linje(`Totalt (${ed(pst)} %)`, ed(v.total), 'border-top:3px solid var(--natt);margin-top:6px;padding-top:4px')}</div>
        ${v.hvem ? `<p style="line-height:1.3;margin-top:18px;font-weight:500;font-size:26px">${v.hvem}</p>` : ''}</div>
      <p class="kred">Tid i bevegelse, alle idretter, til og med ${dato(`${d.meta.aar}-${t.til}`)} begge år.</p>`;
  },
  start(c) {
    // Fjoråret flyter over i årets tall, idrett for idrett.
    c.steg(1, straks => { if (!straks) c.anim(c.q('#tflyt'), [{ clipPath: `inset(0 ${1600 - X1 - B}px 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], 1600, 0, 'ease-in-out'); const g = c.qa('#tgap')[0]; if (!straks && g) c.anim(g, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 900, 1300); });
  },
}];
