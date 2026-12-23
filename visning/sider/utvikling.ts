import type { Wrapped } from '../../src/typer.ts';
import { F, dato, esc, korte, nf, type Side } from '../ramme.ts';

/** Konklusjonen følger tallene. */
export function dom(l: NonNullable<Wrapped['utvikling']>['aar']): string {
  const km = l.map(a => a.km), n = km.length, siste = km[n - 1], foer = km[n - 2], opp = km.slice(1, -1).every((v, i) => v > km[i]);
  if (Math.round(100 * (siste / foer - 1)) === 0) return 'Nøyaktig på nivå med i fjor.';
  if (siste < foer) return opp ? 'Første nedgang i perioden.' : 'Ned fra i fjor.';
  return siste > Math.max(...km.slice(0, -1)) ? opp ? 'Opp hvert eneste år.' : 'Vårt beste år i perioden.' : 'Opp fra i fjor.';
}
const HOYDE = 430;

export const utvikling: Side[] = [{
  id: 'utvikling', tema: 'hvit', kanVises: d => !!d.utvikling,
  html: ({ d }) => {
    const u = d.utvikling!, maks = Math.max(...u.aar.map(a => a.km)), n = u.aar.length, pst = Math.round(100 * (u.aar[n - 1].km / u.aar[n - 2].km - 1));
    return `<style>#uar{position:absolute!important;left:80px;top:240px;width:1010px;height:530px;display:grid;grid-template-columns:repeat(${n},1fr);gap:34px}#uar>div{display:flex;flex-direction:column;justify-content:flex-end;text-align:center}#uar .sum{font:800 62px/1 'Barlow Condensed',sans-serif;margin-bottom:10px}#uar .soyle{background:var(--mel);border-radius:8px 8px 0 0;transform-origin:bottom}#uar .siste .soyle{background:var(--p)}#uar .aar{font:800 46px/1 'Barlow Condensed',sans-serif;margin-top:14px}</style>
      <h2 class="inn">Sykler vi mer enn før?</h2><p class="under inn" style="--d:1;font-size:32px;margin-top:8px">Kilometer i klubben, år for år</p>
      <div id="uar">${u.aar.map((a, i) => `<div class="${i === n - 1 ? 'siste' : ''}"><div ${i === n - 1 ? 'data-steg="1"' : ''}><div class="sum" id="usum${i}">${nf(a.km)}</div><div class="soyle" style="height:${Math.round(HOYDE * .82 * a.km / maks)}px"></div></div><div class="aar">${a.aar}</div><div style="font-size:26px">${a.ryttere} ryttere</div></div>`).join('')}</div>
      <div class="abs" data-steg="1" style="left:1170px;right:80px;top:330px"><div class="stor" style="font-size:150px;white-space:nowrap;color:var(--p)">${pst > 0 ? '+' : pst < 0 ? '−' : ''}${nf(Math.abs(pst))} %</div><p class="liten">fra ${u.aar[n - 2].aar} til ${u.aar[n - 1].aar}</p><p class="under" style="font-size:40px;margin-top:26px">${dom(u.aar)}</p></div>
      <p class="kred">Alle årene er regnet til og med ${dato(`${d.meta.aar}-${u.til}`)}. Gjelder dagens medlemmer.</p>`;
  },
  start(c) {
    const l = c.d.utvikling!.aar, n = l.length, soyler = c.qa('#uar .soyle');
    const voks = (i: number, vent: number) => { c.anim(soyler[i], [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 1100, vent); c.tell(c.q(`#usum${i}`), l[i].km, { vent, tid: 1100 }); };
    for (let i = 0; i < n - 1; i++) voks(i, 300 + i * 450);
    c.steg(1, straks => { if (!straks) voks(n - 1, 0); });
  },
}, {
  id: 'endring', tema: 'natt', kanVises: d => (d.utvikling?.personer.length ?? 0) > 1,
  html: ({ d }) => {
    const u = d.utvikling!, l = u.personer, n = l.length, navn = korte(l.map(p => p.navn), d.meta.navn), rad = Math.min(46, 586 / n), tegn = (v: number) => v > 0 ? '+' : v < 0 ? '−' : '';
    // Felles skala for ned og opp, med plass til tallet utenfor hver søyle.
    const ned = Math.max(0, -l[0].km), opp = Math.max(0, l[n - 1].km), V = 330, B = 960, T = 140, per = (B - (ned ? T : 0) - (opp ? T : 0)) / (ned + opp || 1), null_ = V + (ned ? T + ned * per : 0);
    return `<style>#endr>div{position:absolute!important;left:0;right:0;height:${rad}px;line-height:${rad}px;font-size:${Math.min(30, Math.max(26, rad * .76))}px;font-weight:600}#endr span{position:absolute;white-space:nowrap}#endr .es{top:${rad * .14}px;height:${rad * .72}px;border-radius:4px}#endr .ek{font:800 1.12em/${rad}px 'Barlow Condensed',sans-serif}</style>
      <h2 class="inn">${ned ? 'Hvem trappet ned?' : 'Hvem økte mest?'}</h2><p class="under inn" style="--d:1;font-size:32px;margin-top:8px">Kilometer i ${d.meta.aar} mot ${d.meta.aar - 1}</p>
      <div id="endr" class="fyll"><i style="position:absolute;left:${null_ - 1}px;top:232px;width:2px;height:${n * rad + 12}px;background:#ffffffaa"></i>${l.map((p, i) => {
        const b = Math.max(2, Math.abs(p.km) * per), minus = p.km < 0;
        return `<div style="top:${238 + i * rad}px"><span class="inn" style="--d:${i * .5};left:80px;max-width:240px;overflow:hidden;text-overflow:ellipsis">${esc(navn[i])}</span><span class="es" style="left:${minus ? null_ - b : null_}px;width:${b}px;background:${minus ? '#fff' : F.gra};transform-origin:${minus ? 'right' : 'left'}"></span><span class="ek" style="${minus ? `right:${1600 - null_ + b + 12}px` : `left:${null_ + b + 12}px`}">${tegn(p.km)}${nf(Math.abs(p.km))}</span><span class="inn" style="--d:${i * .5};right:80px;opacity:.85">${p.prosent === null ? '0 km i fjor' : `${tegn(p.prosent)}${nf(Math.abs(p.prosent))} %`}</span></div>`;
      }).join('')}</div>
      <p class="kred">Begge årene er regnet til og med ${dato(`${d.meta.aar}-${u.til}`)}. Private turer og pendling er med.</p>`;
  },
  start(c) {
    // Søylene vokser ut fra null, én og én fra største nedgang.
    c.qa('#endr .es').forEach((e, i) => c.anim(e, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 700, 250 + i * 110));
    c.qa('#endr .ek').forEach((e, i) => c.anim(e, [{ opacity: 0 }, { opacity: 1 }], 300, 750 + i * 110));
  },
}];
