import { F, dato, esc, korte, nf, og, rytter, serie, stor, traakk, type Side } from '../ramme.ts';
const burger = (x: number, y: number) => `<g class="bg" transform="translate(${x} ${y})"><path d="M3 15Q4 1 30 1T57 15Z" fill="${F.p}"/><path d="M0 18h60" stroke="${F.mel}" stroke-width="5"/><path d="M4 23h52" stroke="${F.s}" stroke-width="5"/><path d="M3 27h54q0 8-8 8H11q-8 0-8-8Z" fill="${F.p}"/></g>`;
const PLASSHOLDER = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%"><path fill="${F.mint}" d="M0 0h400v300H0z"/><circle cx="300" cy="80" r="30" fill="#fff"/><path d="M0 190 90 90 150 150 230 60 320 160 400 110V300H0Z" fill="${F.mel}"/><path d="M0 210H400V300H0Z" fill="${F.gra}"/><path d="M0 225C60 205 110 240 170 228 230 215 340 205 400 215V300H0Z" fill="${F.p}"/><path d="M130 300C180 268 130 250 185 236S262 226 250 214L264 214C282 230 220 236 212 250S270 272 256 300Z" fill="${F.natt}"/></svg>`;

export const samlet: Side[] = [{
  id: 'hamburgere', tema: 'mint', kanVises: d => d.hamburgere.antall > 0,
  html: ({ d }) => {
    const h = d.hamburgere, per = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(p => h.antall / p <= 143) ?? 1000, n = Math.max(1, Math.round(h.antall / per));
    return `<h2 class="inn" style="width:700px">Hvor mange hamburgere brant vi av?</h2><p class="under inn" style="--d:1;margin-top:26px;width:600px" id="gjett">Gjett høyt.</p>
      <div data-steg="1"><div class="stor" id="ant" style="font-size:230px;margin-top:26px">${nf(h.antall)}</div><p class="under" style="width:620px;font-size:34px">hamburgere${per > 1 ? `. Hver på tegningen er ${per}.` : '.'}</p></div>
      <svg class="abs" style="left:770px;top:130px;width:760px" viewBox="0 0 760 640" id="stabel"><path d="M-20 612H760l-30 26H10Z" fill="#fff"/><g id="burgere" style="opacity:0">${serie(n, i => burger(i % 11 * 68 + 4, 572 - Math.floor(i / 11) * 43)).join('')}</g></svg>
      <p class="kred">528 kcal per burger. Strava anslår energien når turen mangler wattmåler.</p>`;
  },
  start(c) {
    c.steg(1, straks => {
      c.q('#gjett').textContent = `Vi forbrente ${nf(c.d.hamburgere.kcal)} kcal.`; c.q('#burgere').style.opacity = '1';
      if (straks) return;
      c.tell(c.q('#ant'), c.d.hamburgere.antall, { tid: 2400 });
      c.qa('.bg').forEach((b, i) => c.anim(b, [{ opacity: 0, translate: '0 -240px' }, { opacity: 1, translate: '0 0' }], 420, i * 18, 'cubic-bezier(.4,0,.7,1)'));
    });
  },
}, {
  id: 'fellestur', tema: 'dyp', kanVises: d => !!d.fellestur,
  html: ({ d, bilde }) => {
    const f = d.fellestur!, navn = korte(f.deltakere, d.meta.navn);
    return `<div id="foto" class="abs" style="left:90px;top:130px;width:740px;background:#fff;padding:22px 22px 70px;transform:rotate(-3deg)"><div style="aspect-ratio:4/3;overflow:hidden;position:relative">${PLASSHOLDER}${bilde ? `<img alt="" src="/bilder/${encodeURIComponent(bilde)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}</div></div>
      <div style="margin-left:850px"><h2 class="inn">Dagen ingen glemmer</h2><p class="under inn" style="--d:1;margin-top:20px;font-size:34px">Lengste fellestur, ${dato(f.dato, true)}</p>
      <svg viewBox="0 0 350 60" style="width:100%;margin:22px 0"><path id="strek" pathLength="1" stroke-dasharray="1" d="M8 50C40 52 40 12 75 15S110 50 145 42 160 4 200 7 230 46 265 38 300 8 342 10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>
      <div class="inn" style="--d:2;display:grid;grid-template-columns:1fr 1.2fr;gap:22px"><div><div class="stor" id="fkm" style="font-size:130px">${nf(f.km)}</div>kilometer</div><div><div class="stor" id="fhm" style="font-size:130px">${nf(f.hoydemeter)}</div>høydemeter</div></div>
      <p class="inn tilpass" style="--d:3;margin-top:24px;font-weight:600;max-height:170px">${esc(og(navn))}</p></div>`;
  },
  start(c) {
    const f = c.d.fellestur!; c.tell(c.q('#fkm'), f.km, { vent: 300 }); c.tell(c.q('#fhm'), f.hoydemeter, { vent: 300 });
    c.anim(c.q('#foto'), { opacity: 0, transform: 'translateY(-70%) rotate(16deg)' }, 900, 50); c.anim(c.q('#strek'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 2000, 500, 'ease');
  },
}, {
  id: 'feltet', tema: 'gronn',
  html: ({ d }) => {
    const n = Math.min(d.meta.ryttere, 30), rader = n > 18 ? 3 : n > 8 ? 3 : 2, T = [F.mint, '#fff', F.mel], per = Math.ceil(n / rader); let igjen = n, html = '';
    for (let r = 0; r < rader; r++) {
      const a = Math.min(igjen, r === rader - 1 ? igjen : per), s = (1.15 + r * .3) * Math.min(1, 7 / per), x0 = r % 2 ? 90 : 30; igjen -= a;
      html += serie(a, i => `<g class="felt" data-x="${x0 + i * (1500 - 185 * s) / Math.max(per - 1, 1)}" data-y="${720 + r * 55 - 138 * s}" data-s="${s}">${rytter(T[(i + r) % 3], F.mel, '#fff')}</g>`).join('');
    }
    return `<svg class="fyll" viewBox="0 0 1600 900"><path d="M0 600C250 500 420 600 700 540S1300 480 1600 560V900H0Z" fill="${F.dyp}"/><path d="M0 716H1600V900H0Z" fill="${F.natt}"/>${html}</svg>
      <h2 class="inn" style="font-size:150px">${d.meta.ryttere} ryttere. Ett felt.</h2><div class="inn" style="--d:1;display:flex;justify-content:space-between;margin-top:34px">${([['kilometer', d.sum.km], ['høydemeter', d.sum.hoydemeter], ['turer', d.sum.turer], ['timer i setet', d.sum.timer]] as const).map(([t, v]) => `<div><div class="stor" style="font-size:120px">${nf(v)}</div>${t}</div>`).join('')}</div><p class="abs under" style="left:80px;bottom:18px;font-size:32px">${stor('takk for i år. Vi ses på veien.')}</p>`;
  },
  start(c) {
    const l = c.qa<SVGElement>('.felt'), sett = (g: SVGElement, x: number, y: number) => g.setAttribute('transform', `translate(${+g.dataset.x! + x} ${+g.dataset.y! + y}) scale(${g.dataset.s})`);
    l.forEach((g, i) => { traakk(g, i * .9); sett(g, 0, 0); });
    c.loop(t => l.forEach((g, i) => { traakk(g, t * (6 + i % 3 * .5) + i); sett(g, Math.max(0, 1 - t / 2) ** 3 * -1700 + Math.sin(t * .7 + i * 1.7) * 14, Math.sin(t * 3 + i) * 2); }));
  },
}];
