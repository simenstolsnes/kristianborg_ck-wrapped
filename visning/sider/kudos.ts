import { F, esc, korte, liste, nf, serie, type Side } from '../ramme.ts';
const hjerte = (x: number, y: number, s: number, f: string, k = '') => `<path class="${k}" transform="translate(${x} ${y}) scale(${s})" fill="${f}" d="M12 21C5 15 1 11.5 1 7a5.5 5.5 0 0 1 11-1.5A5.5 5.5 0 0 1 23 7c0 4.5-4 8-11 14Z"/>`;

export const kudos: Side[] = [{
  id: 'kudosquiz', tema: 'natt', kanVises: d => d.sum.kudos > 10,
  html: ({ d }) => `<style>#valg{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;margin-top:80px}#valg div{cursor:pointer;border-radius:20px;background:var(--p);height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;transition:opacity .4s,background .4s,color .4s}#valg .feil{opacity:.35}#valg .rett{background:#fff;color:var(--natt)}.konf{position:absolute!important;top:45%;left:50%;width:22px;height:22px;border-radius:50%}</style>
    <h2 class="inn" style="width:1200px">Hvor mange kudos fikk turene våre?</h2><div id="valg" class="inn" style="--d:1">${d.kudos.quiz.map((n, i) => `<div data-n="${n}"><span class="under">${'ABC'[i]}</span><span class="stor" style="font-size:150px">${nf(n)}</span></div>`).join('')}</div>
    <p class="under" id="svar" style="font-size:44px;margin-top:50px">Rekk opp hånda.</p>`,
  start(c) {
    c.steg(1, straks => {
      c.qa('#valg div').forEach(b => { const ok = +b.dataset.n! === c.d.sum.kudos; b.classList.add(ok ? 'rett' : 'feil'); if (ok && !straks) c.anim(b, [{ transform: 'none' }, { transform: 'scale(1.07) rotate(-1.5deg)' }, { transform: 'none' }], 500); });
      c.q('#svar').textContent = `${nf(c.d.sum.kudos)} kudos på ett år.`;
      if (!straks) serie(60, i => { const e = document.createElement('i'); e.className = 'konf'; e.style.cssText = `background:${[F.mel, '#fff', F.s][i % 3]};opacity:0`; c.el.append(e); c.anim(e, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${Math.random() * 1500 - 750}px,${Math.random() * 860 - 430}px)` }], 1600); });
    });
  },
}, {
  id: 'kudosanalyse', tema: 'hvit', kanVises: d => d.sum.kudos > 0,
  html: ({ d }) => {
    const k = d.kudos, maks = Math.max(...k.klasser.map(x => x.snitt), 1), n = k.nett, kort = n ? korte(n.navn, d.meta.navn) : [];
    const P = kort.map((_, i) => { const a = i / kort.length * 2 * Math.PI; return [300 + 195 * Math.sin(a), 300 - 195 * Math.cos(a), a]; });
    return `<style>#s-kudosanalyse .liste li{font-size:44px;padding:9px 0;gap:12px;grid-template-columns:.6em 1fr auto}#s-kudosanalyse .n{font-size:.78em}.rad{display:grid;grid-template-columns:172px 1fr;align-items:center;font-size:27px;margin-top:16px}.rad div{display:flex;align-items:center;gap:12px;font:800 46px/1 "Barlow Condensed",sans-serif}.rad i{height:46px;background:var(--p);transform-origin:0 0}</style>
      <h2 class="inn">${k.korrelasjon > .2 ? 'Lange turer gir mest kjærlighet' : 'Kjærligheten teller ikke kilometer'}</h2>
      <div class="abs" style="left:80px;top:225px;width:440px"><h3 class="inn">Kudos per tur</h3>${k.klasser.map(x => `<div class="rad"><span>${x.navn}</span><div><i style="width:${x.snitt / maks * 160}px"></i>${x.turer ? nf(x.snitt, 1) : '–'}</div></div>`).join('')}<p class="inn liten" style="--d:4;margin-top:30px">Snittet er ${nf(k.perTur, 1)} per tur.</p></div>
      ${n ? `<svg class="abs" style="left:530px;top:215px;width:560px" viewBox="0 0 600 640">${[...n.baand].reverse().map((b, i, l) => `<path class="band" pathLength="1" stroke-dasharray="1" d="M${P[b.a][0]} ${P[b.a][1]}Q300 300 ${P[b.b][0]} ${P[b.b][1]}" fill="none" stroke="${i === l.length - 1 ? F.s : F.p}" stroke-opacity="${i === l.length - 1 ? 1 : .5}" stroke-width="${Math.max(2, b.antall / n.baand[0].antall * 16)}" stroke-linecap="round"/>`).join('')}${P.map(([x, y, a], i) => `<circle cx="${x}" cy="${y}" r="16" fill="${F.natt}"/><text x="${300 + 226 * Math.sin(a)}" y="${309 - 228 * Math.cos(a)}" font-size="29" font-weight="600" fill="${F.natt}" text-anchor="${Math.abs(Math.sin(a)) < .1 ? 'middle' : Math.sin(a) > 0 ? 'start' : 'end'}">${esc(kort[i])}</text>`).join('')}<text x="300" y="622" font-size="29" font-weight="600" text-anchor="middle" fill="${F.natt}">Sterkeste bånd: ${esc(kort[n.baand[0].a])} og ${esc(kort[n.baand[0].b])}</text></svg>`
      : `<svg class="abs" style="left:600px;top:270px;width:440px" viewBox="0 0 24 24">${hjerte(0, 0, 1, F.p, 'puls')}<text class="bc" x="12" y="13" font-size="6" fill="#fff" text-anchor="middle">${nf(k.perTur, 1)}</text></svg>`}
      <div class="abs" style="right:80px;top:225px;width:400px"><h3 class="inn" style="margin-bottom:10px">Fikk flest</h3>${liste(k.fikk, v => nf(v), { steg: 1, bak: 1 })}<h3 class="inn" style="margin:34px 0 10px">${k.ga ? 'Ga flest i klubben' : 'Flest per tur'}</h3>${liste(k.ga ?? k.perTurListe, v => nf(v, k.ga ? 0 : 1), { steg: 2, bak: 2 })}</div>`;
  },
  start(c) {
    c.qa('.rad i').forEach((e, i) => c.anim(e, { transform: 'scaleX(0)' }, 900, 250 + i * 150));
    c.qa('.band').forEach((e, i) => c.anim(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 1100, 400 + i * 120));
  },
}, {
  id: 'kudosfolger', tema: 'gronn', kanVises: d => !!d.kudos.perFolger,
  html: ({ d }) => `<h2 class="inn">Hvem har de ivrigste følgerne?</h2><p class="under inn" style="--d:1;margin-top:14px;font-size:34px">Så mange av 100 følgere gir kudos på en vanlig tur.</p>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:60px;margin-top:34px">${[1, 0, 2].filter(i => d.kudos.perFolger!.rader[i]).map(i => { const r = d.kudos.perFolger!.rader[i]; return `<div class="flokk inn" style="--d:2;text-align:center"><svg viewBox="0 0 300 300" style="width:330px;margin:0 auto">${serie(100, k => { const pa = k < Math.round(r.verdi); return `<circle cx="${k % 10 * 30 + 15}" cy="${Math.floor(k / 10) * 30 + 15}" r="6" fill="${F.mel}" opacity=".55"/>${pa ? `<g data-steg="${r.plass === 1 ? 2 : 1}" class="h">${hjerte(k % 10 * 30 + 2, Math.floor(k / 10) * 30 + 2, 1.08, '#fff')}</g>` : ''}`; }).join('')}</svg><div data-steg="${r.plass === 1 ? 2 : 1}"><div class="stor" style="font-size:96px;margin-top:16px">${nf(r.verdi, 1)}</div><h3 class="tilpass" style="height:88px;margin-top:6px">${r.plass}. ${esc(r.navn)}</h3></div></div>`; }).join('')}</div>`,
  start(c) { for (const n of [1, 2]) c.steg(n, straks => { if (!straks) c.qa('.flokk').forEach(f => f.querySelectorAll(`.h[data-steg="${n}"]`).forEach((h, i) => c.anim(h, { opacity: 0 }, 250, 300 + i * 60))); }); },
}, {
  id: 'bildekudos', tema: 'dyp', kanVises: d => !!d.kudos.bilde,
  html: ({ d, bilde }) => {
    const b = d.kudos.bilde!, k = d.kudos.kommentar, pst = b.uten ? Math.round(100 * (b.med / b.uten - 1)) : 0;
    const kort = (navn: string, v: number, med: boolean, rot: number) => `<div class="polar" style="width:400px;background:#fff;color:var(--natt);padding:20px 20px 16px;transform:rotate(${rot}deg)"><div style="position:relative;height:250px"><svg viewBox="0 0 360 250" style="overflow:hidden">${med ? `<path fill="${F.mint}" d="M0 0h360v250H0z"/><circle cx="280" cy="64" r="26" fill="#fff"/><path d="M0 170 80 80 140 130 210 50 290 140 360 95V250H0Z" fill="${F.mel}"/><path d="M0 190Q180 160 360 195V250H0Z" fill="${F.p}"/>` : `<path fill="#e3efec" d="M0 0h360v250H0z"/><path d="M150 100h60v50h-60zM165 100l6-12h18l6 12" fill="none" stroke="${F.gra}" stroke-width="6"/><circle cx="180" cy="125" r="13" fill="none" stroke="${F.gra}" stroke-width="6"/><path d="M130 175 230 75" stroke="${F.gra}" stroke-width="6"/>`}</svg>${med && bilde ? `<img alt="" src="/bilder/${encodeURIComponent(bilde)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}</div><h3 style="margin-top:16px;font-size:42px">${navn}</h3><div style="display:flex;align-items:center;gap:14px"><svg viewBox="0 0 24 24" width="62">${hjerte(0, 0, 1, F.p, 'puls')}</svg><span class="stor tall" data-v="${v}" style="font-size:108px">${nf(v, 1)}</span></div></div>`;
    return `<h2 class="inn" style="width:1100px">Lønner det seg å ta bilde?</h2><div style="display:flex;gap:70px;margin:54px 0 0 20px">${kort('Uten bilde', b.uten, false, -3)}${kort('Med bilde', b.med, true, 2.5)}</div>
      <div class="abs" data-steg="1" style="left:1060px;right:80px;top:270px"><div class="stor" style="font-size:190px">${pst === 0 ? 'Likt' : `${nf(Math.abs(pst))} %`}</div><p class="under">${pst === 0 ? 'Bildet spiller ingen rolle.' : `${pst > 0 ? 'flere' : 'færre'} kudos på turer med bilde.`}</p>${k ? `<p class="liten" style="margin-top:40px">Med kommentar: ${nf(k.med, 1)} i snitt.<br>Uten kommentar: ${nf(k.uten, 1)}.</p>` : ''}</div><p class="kred">Kudos per tur i snitt. Vi ser en sammenheng, ikke en garanti.</p>`;
  },
  start(c) { c.qa('.tall').forEach(e => c.tell(e, +e.dataset.v!, { d: 1, vent: 500 })); c.qa('.polar').forEach((p, i) => c.anim(p, { transform: `translateY(-900px) rotate(${i ? 24 : -20}deg)` }, 900, 50 + i * 250)); },
}];
