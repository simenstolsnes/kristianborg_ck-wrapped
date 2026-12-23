import { F, MND, nf, esc, rytter, serie, stor, traakk, type Side } from '../ramme.ts';
import { flate } from './kudosmodell.ts';
import { klode } from '../klode.ts';

// Ruten opp fjellet er alltid lik, så den måles én gang når presentasjonen åpnes.
const RUTE = 'M740 880C900 850 1240 880 1260 800S980 740 1020 670 1290 650 1280 580 1120 530 1150 460 1270 420 1255 350 1220 250 1240 170';
const punkter = (() => { const r = document.createElementNS('http://www.w3.org/2000/svg', 'path'); r.setAttribute('d', RUTE); const L = r.getTotalLength(); return Array.from({ length: 401 }, (_, i) => r.getPointAtLength(L * i / 400)); })();

/** Flisene på forsiden har samme helling som den kursive skriften. [venstre, topp, bredde, høyde, klipp]. */
const FORSTE = 690, BREDDE = 400, HELLING = .18, SPALTE = 14;
const flis = (x: number, y: number, h: number, b?: number): [number, number, number, number, string] => { const v = x + (900 - y - h) * HELLING, s = h * HELLING; return [v, y, b ? b + s : 1600 - v, h, `${s}px 0,100% 0,${b ? `${b}px` : '100%'} 100%,0 100%`]; };
const FLISER = [flis(FORSTE, 0, 900, BREDDE), flis(FORSTE + BREDDE + SPALTE, 0, 443), flis(FORSTE + BREDDE + SPALTE, 443 + SPALTE, 443)];

export const aapning: Side[] = [{
  id: 'apning', tema: 'gronn',
  html: ({ d, bilde, bilder }) => `<style>.flis{overflow:hidden;background:var(--dyp)}.flis[style*="top:0px"]::after{content:'';position:absolute;inset:0 0 auto;height:110px;background:linear-gradient(#03211fb0,#03211f00)}.flis img{display:block;width:100%;height:100%;object-fit:cover}</style>
    ${FLISER.map(([x, y, b, h, klipp], i) => `<div class="abs flis" style="left:${x}px;top:${y}px;width:${b}px;height:${h}px;clip-path:polygon(${klipp})">${bilder?.[i] ? `<img alt="" src="/bilder/${encodeURIComponent(bilder[i].fil)}" style="object-position:${esc(bilder[i].fokus ?? '50% 50%')};transform:scale(${bilder[i].zoom ?? 1});transform-origin:${esc(bilder[i].fokus ?? '50% 50%')}" onerror="this.remove()">` : ''}</div>`).join('')}
    <div class="inn" style="display:flex;align-items:center;gap:24px;height:70px"><img alt="" src="/bilder/${encodeURIComponent(bilde ?? 'logo.png')}" style="height:84px" onerror="this.remove()"><p style="font-size:42px;font-weight:600">${esc(d.meta.klubb)}</p></div>
    <h1 class="inn" style="--d:1;font-size:250px;font-style:italic;line-height:.84;margin-top:38px">Året<br>på hjul<br>${d.meta.aar}</h1>`,
  start(c) { // Bildene glir inn langs den samme skrå linjen som skriften heller.
    c.qa('.flis').forEach((e, i) => { const n = i === 1 ? 1 : -1; c.anim(e, { transform: `translate(${n * 900 * HELLING}px,${-n * 900}px)` }, 1100, 150 + i * 220); });
  },
}, {
  id: 'kilometer', tema: 'mint',
  html: ({ d }) => `<canvas class="fyll" id="klode" role="img" aria-label="En rytter sykler ${nf(d.sum.km / 40075, 1)} ganger rundt jordkloden"></canvas><svg class="fyll" viewBox="0 0 1600 900"><g id="helt">${rytter(F.p)}</g></svg>
    <h2 class="inn">Så langt syklet vi sammen</h2>
    <div class="stor" role="img" aria-label="${nf(d.sum.km)}" style="display:flex;font-size:290px;height:1em;line-height:1;overflow:hidden;margin:44px 0 6px">${[...nf(d.sum.km)].map(t => /\d/.test(t) ? `<b class="rull" data-v="${+t}" style="display:block;height:1em;width:.45em;transform:translateY(-${+t + 10}em)">${serie(20, k => `<span style="display:block;height:1em;text-align:center">${k % 10}</span>`).join('')}</b>` : '<b style="width:.15em"></b>').join('')}</div>
    <p class="under inn" style="--d:2;font-size:42px;width:760px">kilometer. ${d.sum.jorda >= 1 ? `Det er ${nf(d.sum.jorda, 1)} ganger rundt jorda.` : `Det er ${nf(d.sum.jorda * 100)} % av veien rundt jorda.`}</p>
    <p class="kred">Tenkt rute: rett østover fra Bergen. Én runde er 40 075 km.</p>`,
  start(c) {
    const g = c.q('#helt'), runder = c.d.sum.km / 40075;
    c.qa('.rull').forEach((e, i) => c.anim(e, { transform: `translateY(-${+e.dataset.v! + 3}em)` }, 1700, i * 90, 'cubic-bezier(.15,.85,.2,1)'));
    flate(c, '#klode', [Math.min(9, 3 + 2 * runder)], (k, [p]) => {
      const e = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2, [x, y] = klode(k, e * runder);
      g.setAttribute('transform', `translate(${x - 97 * 1.4} ${y - 136 * 1.4}) scale(1.4)`); traakk(g, .6 + e * runder * 26);
    });
  },
}, {
  id: 'hoydemeter', tema: 'natt',
  html: ({ d }) => {
    const n = Math.floor(d.sum.everest), kol = n > 60 ? 23 : 15, b = 660 / kol;
    return `<svg class="fyll" viewBox="0 0 1600 900"><path d="M700 900 960 560 1040 620 1240 170 1400 420 1470 350 1640 600V900Z" fill="${F.p}"/><path d="M1240 170 1400 420 1470 350 1640 600V900H1230L1300 620 1236 420Z" fill="${F.dyp}"/><path d="M1240 170 1192 278 1218 296 1240 268 1264 300 1294 254Z" fill="#fff"/><path id="rute" d="${RUTE}" fill="none" stroke="${F.mint}" stroke-width="9" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/><circle id="prikk" r="17" fill="${F.s}" stroke="#fff" stroke-width="7" cx="1240" cy="170"/></svg>
      <h2 class="inn">Og så gikk det oppover</h2><div class="stor inn" id="hm" style="--d:1;font-size:220px;margin:18px 0 10px">${nf(d.sum.hoydemeter)}</div>
      <p class="under inn" style="--d:2;width:640px">høydemeter. ${n >= 1 ? `Som ${nf(n)} ${n === 1 ? 'tur' : 'turer'} opp Mount Everest, fra havet.` : 'Mount Everest får vente til neste år.'}</p>
      <svg class="abs" id="topper" style="left:80px;bottom:60px;width:660px" viewBox="0 0 660 ${Math.max(1, Math.ceil(n / kol)) * b * .9}">${serie(Math.min(n, 200), i => `<path fill="${i % 2 ? '#fff' : F.mel}" d="M${i % kol * b} ${Math.floor(i / kol) * b * .9 + b * .78}l${b * .46} ${-b * .7} ${b * .46} ${b * .7}Z"/>`).join('')}</svg>`;
  },
  start(c) {
    c.tell(c.q('#hm'), c.d.sum.hoydemeter, { vent: 200, tid: 2400 });
    c.qa('#topper path').forEach((p, i) => c.anim(p, { opacity: 0 }, 250, 700 + i * 24));
    const r = c.q('#rute'), p = c.q('#prikk');
    c.loop(t => { const e = 1 - (1 - Math.min(1, Math.max(0, t - .2) / 2.8)) ** 2, q = punkter[Math.round(e * 400)]; r.setAttribute('stroke-dashoffset', String(1 - e)); p.setAttribute('cx', String(q.x)); p.setAttribute('cy', String(q.y)); });
  },
}, {
  id: 'maaneder', tema: 'hvit',
  html: ({ d }) => {
    const m = d.maaneder, maks = Math.max(...m), topp = m.indexOf(maks), siste = Number(d.meta.til.slice(5, 7)), forste = m.slice(0, siste), lavest = forste.indexOf(Math.min(...forste));
    // Januar til april ligger under tittelen, så kurven holdes lav nok der.
    const H = Math.min(560, ...m.slice(0, 4).map((v, i) => (i < 3 ? 350 : 300) * maks / Math.max(v, 1))), P = m.map((v, i) => [80 + i * 131, 790 - v / maks * H]);
    const over = (i: number) => P[i][1] - 28 - .3 * Math.max(0, P[i][1] - Math.min(P[i - 1]?.[1] ?? 900, P[i + 1]?.[1] ?? 900));
    let s = `M-10 ${P[0][1] + 14}L${P[0]}`; P.slice(1).forEach((p, i) => { const o = P[i], x = (o[0] + p[0]) / 2; s += `C${x} ${o[1]} ${x} ${p[1]} ${p[0]} ${p[1]}`; }); s += `L1610 ${P[11][1] + 10}`;
    return `<svg class="fyll" viewBox="0 0 1600 900" role="img" aria-label="Kilometer per måned"><defs><clipPath id="kutt"><rect id="slor" x="-10" width="1620" height="900"/></clipPath></defs><g clip-path="url(#kutt)"><path d="${s}V900H-10Z" fill="${F.p}"/><path d="${s}" fill="none" stroke="${F.natt}" stroke-width="12"/>${P.map((p, i) => `<path d="M${p[0]} ${p[1] + 14}V805" stroke="#fff" opacity=".3" stroke-width="2"/>${i < siste ? `<text class="bc" x="${p[0]}" y="${over(i)}" text-anchor="middle" font-size="${i === topp ? 64 : 38}" fill="${F.natt}">${nf(m[i])}</text>` : ''}`).join('')}<circle cx="${P[topp][0]}" cy="${P[topp][1]}" r="15" fill="${F.s}" stroke="#fff" stroke-width="6"/></g>${P.map((p, i) => `<text x="${p[0]}" y="850" text-anchor="middle" fill="#fff" font-size="30" font-weight="600">${MND[i].slice(0, 3)}</text>`).join('')}</svg>
      <h2 class="inn" style="width:600px">Året som etappeprofil</h2><p class="under inn" style="--d:1;width:470px;margin-top:20px;font-size:34px">${stor(MND[topp])} var kongeetappen. ${stor(MND[lavest])} var ren transport.</p>`;
  },
  start(c) { const s = c.q('#slor'); s.style.transformOrigin = '0 0'; c.anim(s, { transform: 'scaleX(0)' }, 2200, 100, 'cubic-bezier(.4,0,.2,1)'); },
}, {
  id: 'klokka', tema: 'gronn',
  html: ({ d }) => {
    const { timer, fra, til, andel } = d.klokka, maks = Math.max(...timer);
    const punkt = (i: number, r: number) => { const a = i * 15 * Math.PI / 180; return [180 + r * Math.sin(a), 180 - r * Math.cos(a)]; };
    return `<svg class="abs" style="right:70px;top:95px;width:760px" viewBox="22 22 316 316" role="img" aria-label="Starttidspunkt fordelt på døgnet">${timer.map((v, i) => {
      const a = punkt(i + .5, 58), b = punkt(i + .5, 62 + v / maks * 72);
      return v ? `<path class="tag" pathLength="1" stroke-dasharray="1" d="M${a}L${b}" stroke="${i >= fra && i < til ? '#fff' : F.mel}" stroke-width="13"/>` : `<circle cx="${a[0]}" cy="${a[1]}" r="2" fill="${F.mel}"/>`;
    }).join('')}<circle cx="180" cy="180" r="49" fill="#fff"/><g id="viser" style="transform-origin:180px 180px;transform:rotate(${(fra + 1.5) * 15}deg)"><path d="M180 180V143" stroke="${F.s}" stroke-width="6" stroke-linecap="round"/></g><circle cx="180" cy="180" r="7" fill="${F.natt}"/>${[['00', 0], ['06', 6], ['12', 12], ['18', 18]].map(([t, h]) => { const [x, y] = punkt(+h, 148); return `<text x="${x}" y="${y + 5}" text-anchor="middle" fill="#fff" font-size="15" font-weight="600">${t}</text>`; }).join('')}</svg>
      <h2 class="inn" style="width:640px">${fra >= 15 ? 'Når arbeidsdagen er slutt, ruller vi' : fra <= 8 ? 'Vi ruller før kaffen er kald' : 'Midt på dagen ruller vi'}</h2><div class="stor inn" id="andel" style="--d:2;font-size:260px;margin-top:56px">${andel} %</div><p class="under inn" style="--d:3;width:620px">av turene startet mellom kl. ${fra} og ${til}.</p>`;
  },
  start(c) {
    c.tell(c.q('#andel'), c.d.klokka.andel, { etter: ' %', vent: 200 });
    c.qa('.tag').forEach((e, i) => c.anim(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 700, 150 + i * 60));
    c.anim(c.q('#viser'), { transform: 'rotate(-90deg)' }, 2000, 0);
  },
}];
