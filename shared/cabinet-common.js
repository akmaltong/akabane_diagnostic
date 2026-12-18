/* Общие функции кабинета клиента и CRM: разбор диагностики, колесо меридианов, понятные выводы, направления массажа. */
(function(){
const ORGANS=['Лёгкие','Толстая кишка','Желудок','Селезёнка/Поджелудочная','Сердце','Тонкая кишка','Мочевой пузырь','Почки','Перикард','Тройной обогреватель','Жёлчный пузырь','Печень'];
const ORGAN_SHORT={ru:['Лёгкие','Толст. кишка','Желудок','Селезёнка','Сердце','Тонк. кишка','Моч. пузырь','Почки','Перикард','Тр. обогрев.','Жёлч. пузырь','Печень'],
  tg:['Шуш','Рӯдаи ғафс','Меъда','Испурч','Дил','Рӯдаи борик','Масона','Гурдаҳо','Пардаи дил','Се гармкунак','Талхадон','Ҷигар']};
const ORGAN_TG={'Лёгкие':'Шуш','Толстая кишка':'Рӯдаи ғафс','Желудок':'Меъда','Селезёнка/Поджелудочная':'Испурч ва ғадуди зери меъда','Сердце':'Дил','Тонкая кишка':'Рӯдаи борик','Мочевой пузырь':'Масона','Почки':'Гурдаҳо','Перикард':'Пардаи дил','Тройной обогреватель':'Се гармкунак','Жёлчный пузырь':'Талхадон','Печень':'Ҷигар'};
const DIRECTIONS=[
  {id:'head',ru:'Массаж головы и лица',tg:'Массажи сар ва рӯй',ic:'smile'},
  {id:'manual',ru:'Мануальная терапия',tg:'Терапияи мануалӣ',ic:'bone'},
  {id:'visceral',ru:'Висцеральный массаж живота',tg:'Массажи висцералии шикам',ic:'spiral'},
  {id:'lymph',ru:'Лимфодренажный массаж',tg:'Массажи лимфодренажӣ',ic:'drop'},
  {id:'acupressure',ru:'Акупрессура и психосоматика',tg:'Акупрессура ва психосоматика',ic:'yinyang'},
];
const ZONES=['Голова','Лицо','Шея','Плечи','Грудной отдел','Поясница','Крестец','Живот','Руки','Кисти','Ноги','Стопы'];
function dirName(id,lang){const d=DIRECTIONS.find(x=>x.id===id);return d?(d[lang]||d.ru):(id||'')}

function cls(t){const n=Number(t);if(!Number.isFinite(n))return null;if(n<=4)return'excess';if(n<=7)return'normal';if(n<=13)return'deficiency';return'severe'}
function num(v){if(v==null||v==='')return null;if(typeof v==='number')return Number.isFinite(v)?v:null;const m=String(v).replace(',','.').match(/-?\d+(?:\.\d+)?/);return m?parseFloat(m[0]):null}
function rowsOf(raw){
  let r=raw||{};if(typeof r==='string'){try{r=JSON.parse(r)}catch(_){r={}}}
  if(Array.isArray(r))return r;
  for(const c of [r.results,r.measurements,r.rows,r.points,r.data,r.items,r.values,r.meridians])if(Array.isArray(c))return c;
  return[];
}
function sideKey(s){s=String(s||'').toLowerCase();if(s.startsWith('л')||s.startsWith('l'))return'L';if(s.startsWith('п')||s.startsWith('r'))return'R';return''}
function organIdx(x){
  if(x&&Number.isFinite(Number(x.meridian_id))&&Number(x.meridian_id)>=1&&Number(x.meridian_id)<=24)return Math.floor((Number(x.meridian_id)-1)/2);
  const o=String(x.organ||x.meridian||x.name||'').toLowerCase();
  return ORGANS.findIndex(n=>n.toLowerCase().split('/')[0].slice(0,5)===o.slice(0,5));
}
/* Нормализованная диагностика: 24 ячейки (12 органов × лево/право) */
function parse(raw){
  const cells=[];
  rowsOf(raw).forEach((x,i)=>{
    const t=num(x.reaction_time??x.time??x.seconds??x.value);
    let oi=organIdx(x);if(oi<0)oi=Math.floor(i/2)%12;
    let sd=sideKey(x.side);if(!sd)sd=(Number(x.meridian_id)||i+1)%2?'L':'R';
    cells.push({organ:ORGANS[oi],oi,side:sd,time:t,cls:cls(t)});
  });
  const by=k=>cells.filter(c=>c.cls===k);
  return{cells,excess:by('excess'),normal:by('normal'),deficiency:by('deficiency'),severe:by('severe'),total:cells.filter(c=>c.cls).length};
}
const COLORS={excess:'#e08468',normal:'#7fb08a',deficiency:'#8fb0d6',severe:'#e0a756',none:'#3d372d'};
/* SVG-колесо: 12 секторов, каждый поделён на левую и правую сторону тела */
function wheel(d,opt){
  opt=opt||{};const lang=opt.lang||'ru',S=opt.size||300,cx=S/2,cy=S/2,R=S*0.36,r0=S*0.13,lbl=ORGAN_SHORT[lang]||ORGAN_SHORT.ru;
  const cell=(oi,sd)=>d.cells.find(c=>c.oi===oi&&c.side===sd);
  const pt=(a,rad)=>[cx+rad*Math.sin(a),cy-rad*Math.cos(a)];
  let p='';
  for(let i=0;i<12;i++){
    const a0=i*Math.PI/6,a1=(i+1)*Math.PI/6,am=(a0+a1)/2;
    [['L',a0,am],['R',am,a1]].forEach(([sd,b0,b1])=>{
      const c=cell(i,sd),col=COLORS[(c&&c.cls)||'none'];
      const [x0,y0]=pt(b0,R),[x1,y1]=pt(b1,R),[x2,y2]=pt(b1,r0),[x3,y3]=pt(b0,r0);
      p+=`<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)} A${r0},${r0} 0 0 0 ${x3.toFixed(1)},${y3.toFixed(1)}Z" fill="${col}" fill-opacity="${c&&c.cls?0.85:0.35}" stroke="#0e0d0b" stroke-width="${sd==='L'?2:0.6}"><title>${lbl[i]} · ${sd==='L'?(lang==='tg'?'чап':'лево'):(lang==='tg'?'рост':'право')}${c&&c.time!=null?' · '+c.time+' с':''}</title></path>`;
    });
    const [lx,ly]=pt(am,R+S*0.085);
    p+=`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${(S*0.036).toFixed(1)}" fill="currentColor" text-anchor="middle" dominant-baseline="middle">${lbl[i]}</text>`;
  }
  const n=d.normal.length,tot=d.total||24;
  p+=`<text x="${cx}" y="${cy-S*0.02}" font-size="${(S*0.09).toFixed(1)}" font-weight="700" fill="currentColor" text-anchor="middle">${n}/${tot}</text><text x="${cx}" y="${cy+S*0.06}" font-size="${(S*0.035).toFixed(1)}" fill="currentColor" fill-opacity=".7" text-anchor="middle">${lang==='tg'?'дар меъёр':'в норме'}</text>`;
  return`<svg viewBox="0 0 ${S} ${S}" width="100%" style="max-width:${S}px;display:block;margin:auto" role="img" aria-label="${lang==='tg'?'Доираи меридианҳо':'Колесо меридианов'}">${p}</svg>`;
}
function uniq(a){return[...new Set(a)]}
function oname(o,lang){return lang==='tg'?(ORGAN_TG[o]||o):o}
/* Три понятных вывода простыми словами */
function plain(d,lang){
  const tg=lang==='tg',out=[];
  if(!d.total)return out;
  const n=d.normal.length;
  out.push(tg?`Дар меъёр ${n} аз ${d.total} нишондиҳанда.`:`В норме ${n} из ${d.total} показателей.`);
  const ex=uniq(d.excess.map(c=>oname(c.organ,lang)));
  const lo=uniq(d.deficiency.concat(d.severe).map(c=>oname(c.organ,lang)));
  if(ex.length)out.push((tg?'Шиддати зиёдатӣ: ':'Больше напряжения: ')+ex.slice(0,4).join(', ')+(ex.length>4?'…':'')+'.');
  if(lo.length)out.push((tg?'Энергияи кам: ':'Меньше энергии: ')+lo.slice(0,4).join(', ')+(lo.length>4?'…':'')+'.');
  if(out.length<3){
    const asym=[];for(let i=0;i<12;i++){const l=d.cells.find(c=>c.oi===i&&c.side==='L'),r=d.cells.find(c=>c.oi===i&&c.side==='R');if(l&&r&&l.cls&&r.cls&&l.cls!==r.cls)asym.push(oname(ORGANS[i],lang))}
    if(asym.length)out.push((tg?'Фарқ байни тарафи чап ва рост: ':'Разница слева и справа: ')+asym.slice(0,4).join(', ')+'.');
    else if(n===d.total)out.push(tg?'Ҳама нишондиҳандаҳо мувозинат доранд.':'Все показатели в равновесии.');
  }
  return out.slice(0,3);
}
/* Сравнение первой и последней диагностики */
function compare(first,last,lang){
  const tg=lang==='tg',better=[],worse=[];
  for(let i=0;i<12;i++)['L','R'].forEach(sd=>{
    const a=first.cells.find(c=>c.oi===i&&c.side===sd),b=last.cells.find(c=>c.oi===i&&c.side===sd);
    if(!a||!b||!a.cls||!b.cls)return;
    if(a.cls!=='normal'&&b.cls==='normal')better.push(oname(ORGANS[i],lang));
    if(a.cls==='normal'&&b.cls!=='normal')worse.push(oname(ORGANS[i],lang));
  });
  return{from:first.normal.length,to:last.normal.length,better:uniq(better),worse:uniq(worse),
    text:(tg?`Дар меъёр: ${first.normal.length} → ${last.normal.length}.`:`В норме: ${first.normal.length} → ${last.normal.length}.`)+
      (uniq(better).length?(tg?' Беҳтар шуд: ':' Пришли в норму: ')+uniq(better).join(', ')+'.':'')};
}
/* Черновик итога для клиента (правила, без ИИ). Специалист правит текст перед сохранением. */
function summaryDraft(o){
  const {name,diags,sessions,plan,homework}=o,L=[];
  const first=(name||'').trim().split(/\s+/)[0]||'';
  L.push(first?`${first}, вот итог нашей работы на сегодня.`:'Вот итог нашей работы на сегодня.');
  if(diags&&diags.length){
    const last=parse(diags[0].result_json);
    if(diags.length>1){const c=compare(parse(diags[diags.length-1].result_json),last,'ru');L.push(c.text)}
    plain(last,'ru').forEach(x=>L.push(x));
  }
  if(sessions&&sessions.length){
    const used=uniq(sessions.map(s=>s.direction).filter(Boolean)).map(x=>dirName(x,'ru').toLowerCase());
    L.push(`Пройдено сеансов: ${sessions.length}${plan&&plan.total?' из '+plan.total:''}.`+(used.length?' Работали: '+used.join(', ')+'.':''));
    const lr=sessions[sessions.length-1];const re=lr&&lr.details&&lr.details.reaction;
    if(re)L.push('После последнего сеанса: '+String(re).trim().replace(/\.$/,'')+'.');
  }
  if(homework&&homework.length)L.push('Дома: '+homework.map(h=>h.text+(h.freq?' ('+h.freq+')':'')).join('; ')+'.');
  L.push('Это оздоровительная оценка, а не медицинский диагноз. Если что-то беспокоит, напишите мне здесь.');
  return L.join('\n');
}
/* Meridians in the norm: a meridian counts when every side measured is normal */
function meridiansOk(d){const by={};(d&&d.cells||[]).forEach(c=>{if(!c.cls)return;by[c.oi]=(by[c.oi]??true)&&c.cls==='normal'});const k=Object.keys(by);return{n:k.filter(x=>by[x]).length,total:k.length}}
window.Cabinet={meridiansOk,ORGANS,ORGAN_TG,DIRECTIONS,ZONES,COLORS,dirName,parse,wheel,plain,compare,summaryDraft,cls};
})();
