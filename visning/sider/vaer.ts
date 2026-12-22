import type { Fasthet } from '../../src/typer.ts';
import { F, dato, esc, nf, og, regn, regnLoop, rytter, serie, traakk, type Side } from '../ramme.ts';

const KRED = 'Værdata fra Meteorologisk institutt (MET Norge)';
const sky = (x: number, y: number, s: number, f: string) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${f}" d="M20 60a26 26 0 0 1 6-51A38 38 0 0 1 98 14a24 24 0 0 1 6 46Z"/>`;

export const vaer: Side[] = [{
  id: 'klubbvaer', tema: 'mint', kanVises: d => !!d.vaer?.klubb,
  html: ({ d }) => {
    const v = d.vaer!.klubb!, felt = (n: number, hjul: string) => { const a = Math.max(1, Math.round(n)), s = Math.min(1.15, 900 / (a * 165)); return serie(a, i => `<g class="syk" transform="translate(${70 + i * 165 * s} ${-139 * s}) scale(${s})">${rytter(i % 2 ? '#fff' : F.gra, hjul)}</g>`).join(''); };
    return `<svg class="fyll" viewBox="0 0 1600 900"><circle cx="985" cy="370" r="54" fill="#fff"/><path d="M0 500H1600V900H0Z" fill="${F.dyp}"/><path d="M0 478H1600V500H0Z" fill="${F.natt}"/><clipPath id="vk"><path d="M0 500H1600V900H0Z"/></clipPath><g clip-path="url(#vk)"><g transform="translate(0 480)">${regn(70, 1600, 460)}</g></g><path d="M0 792H1600V900H0Z" fill="${F.natt}"/>${sky(700, 520, 1.5, F.natt)}${sky(420, 515, 1.1, F.natt)}<g transform="translate(0 480)">${felt(v.tort, F.natt)}</g><g transform="translate(0 794)">${felt(v.regn, F.mel)}</g></svg>
      <h2 class="inn">Hva skjer når det regner?</h2>
      <div class="abs inn" style="--d:1;left:1120px;top:262px"><div class="stor" style="font-size:130px">${nf(v.tort, 1)}</div><p class="under" style="font-size:32px">ryttere per oppholdsdag</p></div>
      <div class="abs inn" style="--d:2;left:1120px;top:560px;color:#fff"><div class="stor" style="font-size:130px">${nf(v.regn, 1)}</div><p class="under" style="font-size:32px">ryttere per regndag</p></div>
      <div class="abs" data-steg="1" style="right:80px;top:84px;background:#fff;padding:18px 34px 20px;border-bottom:8px solid var(--s)"><span class="stor" style="font-size:110px">${v.prosentFaerre === 0 ? 'Like mange' : `${nf(Math.abs(v.prosentFaerre))} % ${v.prosentFaerre > 0 ? 'færre' : 'flere'}`}</span></div>
      <p class="kred" style="color:#fff;right:80px">Sammenheng innenfor samme måned, turer fra ${esc(d.vaer!.sted)}. ${KRED}</p>`;
  },
  start(c) { regnLoop(c, '.regn', 460); const l = c.qa('.syk'); l.forEach((g, i) => traakk(g, i)); c.loop(t => l.forEach((g, i) => traakk(g, t * 5 + i))); },
}, {
  id: 'allvaer', tema: 'natt', delt: true, kanVises: d => !!d.vaer?.allvaer.length && !!d.vaer.finvaer.length,
  html: ({ d }) => {
    const tall = (l: Fasthet[]) => l.length > 1 ? `Delt mellom ${l.length}. Værfasthet ${nf(l[0].indeks, 2)}.` : `Syklet ${l[0].drittSyklet} av ${l[0].drittDager} drittværsdager og ${l[0].fintSyklet} av ${l[0].fintDager} finværsdager.`;
    const g = d.vaer!.grenser, dritt = `Drittværsdag: minst ${nf(g.drittNedborMm)} mm nedbør, under ${nf(g.drittTemp)} grader i snitt eller ${nf(g.drittVind)} m/s vind i minst ${nf(g.drittVindTimer)} timer.`, fint = `Finværsdag: helt tørt, minst ${nf(g.fintMaksTemp)} grader på det varmeste og under ${nf(g.fintVind)} m/s vind i snitt.`;
    const halv = (steg: number, venstre: string, tittel: string, forklaring: string, l: Fasthet[], farge: string) => `<div class="abs" style="color:${farge};left:${venstre};width:680px;top:92px"><h2 class="inn" style="font-size:78px">${tittel}</h2><p class="liten inn" style="--d:1;margin-top:12px">${forklaring}</p><div data-steg="${steg}"><h3 class="tilpass" style="font-size:92px;max-height:176px;margin-top:16px">${esc(og(l.map(x => x.navn)))}</h3><p class="under" style="font-size:33px;margin-top:18px">${tall(l)}</p></div></div>`;
    return `<svg class="fyll" viewBox="0 0 1600 900"><clipPath id="v1"><path d="M0 0H800V900H0Z"/></clipPath><g clip-path="url(#v1)">${regn(60, 800, 900)}<path d="M0 800H800V900H0Z" fill="${F.dyp}"/><g id="toff" transform="translate(230 590) rotate(-3 140 160) scale(1.52)">${rytter(F.p, '#8FC4BB')}</g><g id="vind" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"><path d="M640 590H720q26 0 26-24t-24-20"/><path d="M610 640H770"/><path d="M660 690H730q24 0 24 22t-20 18"/></g></g>
      <path d="M800 0H1600V900H800Z" fill="${F.mint}"/><g id="sol" style="transform-origin:1490px 630px"><circle cx="1490" cy="630" r="50" fill="#fff"/>${serie(12, i => `<path d="M1490 562v-26" stroke="#fff" stroke-width="9" stroke-linecap="round" transform="rotate(${i * 30} 1490 630)"/>`).join('')}</g><path d="M800 760Q1200 700 1600 780V900H800Z" fill="${F.mel}"/><path d="M800 800H1600V900H800Z" fill="${F.p}"/><g id="myk" transform="translate(980 590) scale(1.52)">${rytter('#fff')}</g></svg>
      ${halv(1, '80px', 'Allværsrytteren', dritt, d.vaer!.allvaer, '#fff')}${halv(2, '860px', 'Finværssyklisten', fint, d.vaer!.finvaer, F.natt)}
      <p class="kred">April–oktober kl. ${g.fraTime}–${g.tilTime}, turer fra ${esc(d.vaer!.sted)}.</p><p class="kred" style="left:860px">${KRED}</p>`;
  },
  start(c) {
    const a = c.q('#toff'), b = c.q('#myk'), sol = c.q('#sol'), v = c.qa('#vind path'); traakk(a, .5); traakk(b, 0); regnLoop(c, '.regn', 900);
    c.loop(t => { traakk(a, t * 9); traakk(b, 0, t * 5); sol.style.transform = `rotate(${t * 8}deg)`; a.setAttribute('transform', `translate(${230 + Math.sin(t * 3) * 7} 590) rotate(-3 140 160) scale(1.52)`); v.forEach((p, i) => p.setAttribute('transform', `translate(${-(t * 420 + i * 230) % 700 + 60} 0)`)); });
  },
}, {
  id: 'kuriosa', tema: 'dyp', kanVises: d => !!d.vaer?.kuriosa,
  html: ({ d }) => {
    const k = d.vaer!.kuriosa!;
    return `<h2 class="inn">Rekorder ingen ba om</h2><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:32px;margin-top:60px">${([['Kaldest', k.kaldest, '°'], ['Våtest', k.vaatest, ' mm'], ['Mest vind', k.vindigst, ' m/s']] as const).map(([t, x, e], i) => `<div class="inn" style="--d:${i + 1};background:#fff;color:var(--natt);padding:40px 34px;height:480px"><h3>${t}</h3><div class="stor" style="font-size:130px;margin:36px 0;color:var(--p)">${nf(x.verdi, 1)}<span style="font-size:.5em">${e}</span></div><h3 class="tilpass" style="height:100px">${esc(og(x.navn))}</h3><p class="liten">${dato(x.dato)}</p></div>`).join('')}</div><p class="kred">${KRED}</p>`;
  },
}];
