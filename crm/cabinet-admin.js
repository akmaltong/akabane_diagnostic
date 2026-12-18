/* CRM: кабинет клиента — отправка ссылки, сеанс по направлениям, план и задания, итог, экран «Сегодня», запись и напоминания.
   Работает поверх crm/index.html (общие переменные pats, appts, sess, sb, e(), ntf() и т.д.).
   Пока в Supabase не запущен shared/client-cabinet.sql, новые функции показывают подсказку и ничего не ломают. */

let chk=[],bookReqs=[],appSet={},pushBy={},calToday=[],cabExtraOk=false;
const planDraft={};
const DOW=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const HW_PRESETS=[
  {text:'Дыхание животом 5 минут',freq:'утром и вечером'},
  {text:'Самомассаж стоп',freq:'перед сном'},
  {text:'Стояние цигун 10 минут',freq:'каждый день'},
  {text:'Тёплая вода 1,5–2 литра',freq:'в течение дня'},
  {text:'Прогулка 30 минут',freq:'каждый день'},
  {text:'Растяжка шеи и плеч',freq:'2 раза в день'},
];
const SQL_HINT='Чтобы это заработало, один раз запустите файл shared/client-cabinet.sql в Supabase → SQL Editor.';

function cabCols(){return pats.length?('course_plan' in pats[0]):cabExtraOk}
function hasCol(o,k){return o&&Object.prototype.hasOwnProperty.call(o,k)}
function dayKey(v){const d=new Date(v);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function hm(v){return new Date(v).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})}
function dLong(v){const t=new Date(v).toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'});return t.charAt(0).toUpperCase()+t.slice(1)}
function rndToken(){const a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')}
function firstName(p){return String(p?.full_name||'').trim().split(/\s+/)[0]||''}
function cabBase(){return location.hostname==='localhost'?'https://akmaltong.github.io/akabane_diagnostic/':location.origin+location.pathname.replace(/crm\/(index\.html)?$/,'')}
function cabUrl(p){return p&&p.access_token?cabBase()+'patient/index.html?t='+encodeURIComponent(p.access_token):''}
function waNum(phone){let n=String(phone||'').replace(/[^\d]/g,'');if(n.startsWith('8')&&n.length===10)n='992'+n.slice(1);if(n.length===9)n='992'+n;return n}

/* ---------- загрузка ---------- */
async function loadExtra(){
  const t0=new Date();t0.setHours(0,0,0,0);const t1=new Date(t0);t1.setDate(t1.getDate()+1);
  const [c,b,s,ps,ce]=await Promise.all([
    sb.from('patient_checkins').select('*').order('created_at',{ascending:false}).limit(600),
    sb.from('booking_requests').select('*').order('slot_start',{ascending:true}),
    sb.from('app_settings').select('*'),
    sb.from('push_subscriptions').select('patient_id'),
    sb.from('calendar_events').select('id,title,start_at,end_at').gte('start_at',t0.toISOString()).lt('start_at',t1.toISOString()).order('start_at'),
  ]);
  cabExtraOk=!c.error&&!b.error&&!s.error;
  chk=c.error?[]:c.data||[];
  bookReqs=b.error?[]:b.data||[];
  appSet={};(s.error?[]:s.data||[]).forEach(r=>appSet[r.key]=r.value||{});
  pushBy={};(ps.error?[]:ps.data||[]).forEach(r=>pushBy[r.patient_id]=(pushBy[r.patient_id]||0)+1);
  calToday=ce.error?[]:ce.data||[];
  const nb=newBookings().length,dot=document.getElementById('todayDot');
  if(dot)dot.style.display=nb?'block':'none';
}
function newBookings(){return bookReqs.filter(r=>r.status==='new'&&new Date(r.slot_start)>Date.now())}
function pchk(id){return chk.filter(c=>c.patient_id===id)}

/* Не перерисовывать карточку, пока вы печатаете в поле (иначе пропадает курсор и текст) */
(function(){
  const base=render;
  render=function(){
    const a=document.activeElement;
    const typing=a&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&!/checkbox|radio|button|file/.test(a.type)))&&a.closest&&a.closest('#tabBody,#todayEl');
    if(typing){
      document.title=unrdCnt()?`(${unrdCnt()}) Akabane CRM`:'Akabane CRM';
      document.getElementById('inboxDot').style.display=unrdCnt()?'block':'none';
      if(nav==='patients')renderList();
      return;
    }
    base();
  };
})();

/* ---------- общее окно ---------- */
function cabModal(id,title,body,foot){
  let m=document.getElementById(id);
  if(!m){m=document.createElement('div');m.id=id;m.className='modal-ov';m.onclick=ev=>{if(ev.target===m)closeMod(id)};document.body.appendChild(m)}
  m.innerHTML=`<div class="modal-bx"><div class="modal-hd"><div><div class="modal-lbl">АКАБАНЕ CRM</div><div class="modal-ttl">${title}</div></div><button class="modal-cl" onclick="closeMod('${id}')">✕</button></div>${body}${foot?`<div class="modal-ft">${foot}</div>`:''}</div>`;
  m.style.display='flex';
  return m;
}
function zchips(name,list,sel){return`<div class="zchips">${list.map(x=>{const v=typeof x==='string'?x:x.id,l=typeof x==='string'?e(x):(KI(x.ic)+' '+e(x.ru));return`<label class="zchip${sel.includes(v)?' on':''}"><input type="checkbox" name="${name}" value="${e(v)}"${sel.includes(v)?' checked':''} onchange="this.parentNode.classList.toggle('on',this.checked)">${l}</label>`}).join('')}</div>`}
function zvals(name,root){return Array.from((root||document).querySelectorAll(`input[name="${name}"]:checked`)).map(x=>x.value)}

/* ============ 1. Отправить кабинет ============ */
let sendLang='ru';
function cabMsg(p,lang){
  const n=firstName(p),u=cabUrl(p);
  return lang==='tg'
    ?`Ассалому алейкум${n?', '+n:''}! Ин кабинети шахсии шумо дар Академияи Kungfuman аст: натиҷаҳои ташхис, нақшаи курс, супоришҳои хонагӣ ва чат бо ман. Истинодро кушоед ва ба экрани асосии телефон илова кунед:\n${u}`
    :`Здравствуйте${n?', '+n:''}! Это ваш личный кабинет в Академии Kungfuman: результаты диагностики, план курса, задания на дом и чат со мной. Откройте ссылку и добавьте её на главный экран телефона:\n${u}`;
}
async function openSendCab(id){
  let p=gp(id);if(!p)return;
  if(!p.access_token){
    const t=rndToken();const r=await sb.from('patients').update({access_token:t}).eq('id',id);
    if(r.error)return ntf('Не удалось создать ссылку: '+r.error.message,'err');
    p.access_token=t;
  }
  const u=cabUrl(p),num=waNum(p.phone);
  const pinOn=hasCol(p,'portal_pin_hash')&&p.portal_pin_hash;
  const locked=p.pin_locked_until&&new Date(p.pin_locked_until)>Date.now();
  const body=`
    <div style="font-size:13px;color:var(--text2);margin-bottom:12px">Клиент: <b style="color:var(--text)">${e(p.full_name||'')}</b>${p.phone?' · '+e(p.phone):''}</div>
    <div class="fg full" style="margin-bottom:10px"><label class="fl">Ссылка на кабинет</label>
      <div style="display:flex;gap:6px"><input class="fi" readonly value="${e(u)}" onclick="this.select()"><button class="btn btn-s" onclick="cabCopy(${JSON.stringify(u).replace(/"/g,'&quot;')},'Ссылка скопирована')">Копировать</button></div></div>
    <div class="fg full" style="margin-bottom:6px"><label class="fl" style="display:flex;justify-content:space-between;align-items:center">Текст сообщения <span><span class="zchip${sendLang==='ru'?' on':''}" onclick="setSendLang('${p.id}','ru')">RU</span> <span class="zchip${sendLang==='tg'?' on':''}" onclick="setSendLang('${p.id}','tg')">TJ</span></span></label>
      <textarea class="fta" id="sc-text" style="min-height:110px" oninput="scLinks('${p.id}')">${e(cabMsg(p,sendLang))}</textarea></div>
    <div style="font-size:11px;color:var(--text3);margin-bottom:12px">Сообщение уйдёт, только когда вы сами нажмёте «Отправить» в WhatsApp или Telegram.</div>
    <div class="card-acts" style="margin-bottom:14px">
      ${num?`<a class="btn btn-go" id="sc-wa" target="_blank" rel="noopener"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-chat"/></svg> WhatsApp</a>`:'<span style="font-size:12px;color:var(--text3)">Нет телефона для WhatsApp</span>'}
      <a class="btn btn-s" id="sc-tg" target="_blank" rel="noopener"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-plane"/></svg> Telegram</a>
      ${navigator.share?`<button class="btn btn-s" onclick="scShare('${p.id}')"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-share"/></svg> Другое…</button>`:''}
      <button class="btn btn-s" onclick="cabCopy(document.getElementById('sc-text').value,'Текст скопирован')"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-copy"/></svg> Текст</button>
    </div>
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
      <div id="sc-qr" style="background:#fff;border-radius:12px;padding:8px;width:176px;height:176px;display:flex;align-items:center;justify-content:center;color:#888;font-size:11px">QR-код…</div>
      <div style="flex:1;min-width:170px;font-size:12px;color:var(--text2);line-height:1.5">Клиент рядом? Покажите QR-код, он наведёт камеру телефона и сразу откроет свой кабинет.</div>
    </div>
    <div class="sec-l">Безопасность</div>
    <div class="entry" style="font-size:12px;color:var(--text2);line-height:1.6">
      PIN-код: <b style="color:var(--text)">${!hasCol(p,'portal_pin_hash')?'появится после запуска SQL':pinOn?(locked?'стоит, вход временно закрыт после неверных попыток':'клиент поставил'):'не установлен'}</b><br>
      Напоминания на телефоне: <b style="color:var(--text)">${pushBy[p.id]?'включены ('+pushBy[p.id]+')':'не включены'}</b>
      <div class="card-acts" style="margin-top:10px">
        ${pinOn?`<button class="btn btn-s" onclick="resetPin('${p.id}')">Сбросить PIN</button>`:''}
        <button class="btn btn-rm" onclick="newCabLink('${p.id}')">Выдать новую ссылку</button>
      </div>
    </div>`;
  cabModal('sendCabMod','Отправить кабинет',body,`<button class="btn btn-s" onclick="openCab('${p.id}')">Открыть кабинет</button><button class="btn btn-s" onclick="closeMod('sendCabMod')">Закрыть</button>`);
  scLinks(p.id);cabQR(u);
}
function setSendLang(id,l){sendLang=l;openSendCab(id)}
function scLinks(id){
  const p=gp(id);if(!p)return;const t=document.getElementById('sc-text')?.value||'',u=cabUrl(p);
  const wa=document.getElementById('sc-wa');if(wa)wa.href='https://wa.me/'+waNum(p.phone)+'?text='+encodeURIComponent(t);
  const tg=document.getElementById('sc-tg');if(tg)tg.href='https://t.me/share/url?url='+encodeURIComponent(u)+'&text='+encodeURIComponent(t.replace(u,'').trim());
}
async function scShare(id){const t=document.getElementById('sc-text')?.value||'';try{await navigator.share({text:t})}catch(_){}}
async function cabCopy(t,msg){try{await navigator.clipboard.writeText(t);ntf(msg||'Скопировано')}catch(_){prompt('Скопируйте:',t)}}
function loadQRLib(){
  if(window.qrcode)return Promise.resolve();
  if(window._qrP)return window._qrP;
  window._qrP=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  return window._qrP;
}
async function cabQR(u){
  const box=document.getElementById('sc-qr');if(!box)return;
  try{await loadQRLib();const q=qrcode(0,'M');q.addData(u);q.make();box.innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});const sv=box.querySelector('svg');if(sv){sv.style.width='160px';sv.style.height='160px'}}
  catch(_){box.textContent='QR не загрузился (нет интернета)'}
}
async function resetPin(id){
  if(!confirm('Сбросить PIN клиента? Он снова войдёт по ссылке и сможет поставить новый PIN.'))return;
  const r=await sb.from('patients').update({portal_pin_hash:null,pin_fails:0,pin_locked_until:null}).eq('id',id);
  if(r.error)return ntf(r.error.message,'err');
  ntf('PIN сброшен');await load(true);openSendCab(id);
}
async function newCabLink(id){
  if(!confirm('Старая ссылка перестанет работать, и клиенту нужно будет отправить новую. Продолжить?'))return;
  const r=await sb.from('patients').update({access_token:rndToken()}).eq('id',id);
  if(r.error)return ntf(r.error.message,'err');
  ntf('Новая ссылка готова');await load(true);openSendCab(id);
}

/* ============ 5. Сеанс по направлениям ============ */
function openSessMod(id){
  const p=gp(id);if(!p)return;
  const n=pses(id).length+1;
  const plan=(hasCol(p,'course_plan')&&p.course_plan)||{};
  const lastDir=(pses(id).slice(-1)[0]||{}).direction||(plan.directions||[])[0]||'';
  const today=appts.filter(a=>a.patient_id===id&&a.status==='planned'&&dayKey(a.start_at)===dayKey(Date.now()));
  const body=`
    <div class="fields">
      <div class="fg"><label class="fl">Дата и время</label><input class="fi" id="ss-date" type="datetime-local" value="${e(toLocal(new Date().toISOString()))}"></div>
      <div class="fg"><label class="fl">Направление</label><select class="fsel" id="ss-dir"><option value="">—</option>${Cabinet.DIRECTIONS.map(d=>`<option value="${d.id}"${d.id===lastDir?' selected':''}>${e(d.ru)}</option>`).join('')}</select></div>
      <div class="fg full"><label class="fl">Зоны</label>${zchips('ss-zone',Cabinet.ZONES,[])}</div>
      <div class="fg full"><label class="fl">Техника, точки</label><input class="fi" id="ss-tech" placeholder="Например: шейно-воротниковая зона, LI4, GB20"></div>
      <div class="fg full"><label class="fl">Реакция клиента</label><input class="fi" id="ss-react" placeholder="Например: ушло напряжение в шее, стало легче дышать"></div>
      <div class="fg full"><label class="fl">Заметка для себя (клиент не видит)</label><textarea class="fta" id="ss-note" style="min-height:56px"></textarea></div>
      <div class="fg full"><label class="fl">Для клиента (увидит в кабинете)</label><textarea class="fta" id="ss-client" style="min-height:56px" placeholder="Коротко: что делали и на что обратить внимание дома"></textarea></div>
      ${today.length?`<label class="fg full" style="flex-direction:row;gap:8px;align-items:center;font-size:13px;color:var(--text2)"><input type="checkbox" id="ss-came" checked> Отметить сегодняшний приём «Пришёл»</label>`:''}
    </div>`;
  cabModal('sessMod',`Сеанс ${n}`,body,`<button class="btn btn-v" onclick="saveSess('${id}')">Сохранить сеанс</button><button class="btn btn-s" onclick="closeMod('sessMod')">Отмена</button>`);
}
async function saveSess(id){
  const g=x=>(document.getElementById(x)?.value||'').trim();
  const n=pses(id).length+1;
  const when=fromLocal(g('ss-date'))||new Date().toISOString();
  const details={zones:zvals('ss-zone'),technique:g('ss-tech')||null,reaction:g('ss-react')||null,client_note:g('ss-client')||null};
  const row={patient_id:id,session_number:n,session_date:when,note:g('ss-note')};
  let r=await sb.from('therapy_sessions').insert({...row,direction:g('ss-dir')||null,details});
  if(r.error&&/direction|details|column/i.test(r.error.message)){
    const extra=[g('ss-dir')?Cabinet.dirName(g('ss-dir')):'',details.zones.join(', '),details.technique,details.reaction].filter(Boolean).join(' · ');
    r=await sb.from('therapy_sessions').insert({...row,note:[extra,row.note].filter(Boolean).join('\n')});
    if(!r.error)ntf('Сеанс сохранён без направлений. '+SQL_HINT,'err');
  }
  if(r.error)return ntf('Ошибка: '+r.error.message,'err');
  const cur=gp(id);
  const st=(cur?.status==='new'||cur?.status==='diagnostic'||cur?.status==='course')?'course':cur?.status||'course';
  await sb.from('patients').update({status:st}).eq('id',id);
  if(document.getElementById('ss-came')?.checked){
    const ids=appts.filter(a=>a.patient_id===id&&a.status==='planned'&&dayKey(a.start_at)===dayKey(Date.now())).map(a=>a.id);
    if(ids.length)await sb.from('appointments').update({status:'came'}).in('id',ids);
  }
  closeMod('sessMod');ntf(`Сеанс ${n} добавлен`);await load(true);
}
function sessExtra(s){
  const d=s.details||{},bits=[];
  if(s.direction)bits.push(`<span class="dir-pill">${(Cabinet.DIRECTIONS.find(x=>x.id===s.direction)||{}).ic?KI(Cabinet.DIRECTIONS.find(x=>x.id===s.direction).ic):''} ${e(Cabinet.dirName(s.direction))}</span>`);
  (d.zones||[]).forEach(z=>bits.push(`<span class="zone-pill">${e(z)}</span>`));
  let h=bits.length?`<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px">${bits.join('')}</div>`:'';
  if(d.technique)h+=`<div class="entry-note"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-hand"/></svg> ${e(d.technique)}</div>`;
  if(d.reaction)h+=`<div class="entry-note">↳ ${e(d.reaction)}</div>`;
  if(d.client_note)h+=`<div class="entry-note" style="color:var(--green)">Клиенту: ${e(d.client_note)}</div>`;
  return h;
}

/* ============ 5–6, 9. План курса, задания, самочувствие, итог ============ */
function pd(p){
  if(!planDraft[p.id]){
    const pl=p.course_plan||{};
    planDraft[p.id]={total:pl.total||'',dirs:(pl.directions||[]).slice(),goal:pl.goal||'',hw:(Array.isArray(p.homework)?p.homework:[]).map(x=>({text:x.text||'',freq:x.freq||''})),sum:p.client_summary||'',dirty:false};
  }
  return planDraft[p.id];
}
function pdSet(id,k,v){const d=planDraft[id];if(!d)return;d[k]=v;d.dirty=true}
function pdHw(id,i,k,v){const d=planDraft[id];if(!d||!d.hw[i])return;d.hw[i][k]=v;d.dirty=true}
function pdDir(id,el){const d=planDraft[id];if(!d)return;d.dirs=zvals('pl-dir');d.dirty=true;el.parentNode.classList.toggle('on',el.checked)}
function addHw(id,preset){const d=planDraft[id];d.hw.push(preset!=null?{...HW_PRESETS[preset]}:{text:'',freq:''});d.dirty=true;renderTab()}
function rmHw(id,i){const d=planDraft[id];d.hw.splice(i,1);d.dirty=true;renderTab()}

function tabPlan(p){
  if(!hasCol(p,'course_plan'))return`<div class="entry" style="border-color:var(--amber);line-height:1.6">План курса, задания на дом, самочувствие и итог для клиента появятся здесь.<br>${SQL_HINT}</div>`;
  const d=pd(p),came=visitCount(p.id),done=pses(p.id).length,tot=Number(d.total)||0;
  const ch=pchk(p.id);
  const pct=tot?Math.min(100,Math.round(Math.max(came,done)/tot*100)):0;
  return`
  <div class="sec-l">План курса</div>
  <div class="entry">
    <div class="fields" style="margin-bottom:8px">
      <div class="fg"><label class="fl">Сеансов в курсе</label><input class="fi" type="number" min="1" max="60" value="${e(d.total)}" oninput="pdSet('${p.id}','total',this.value)"></div>
      <div class="fg"><label class="fl">Пройдено</label><div style="padding:9px 0;font-size:14px">${Math.max(came,done)}${tot?' из '+tot:''}</div></div>
      <div class="fg full"><label class="fl">Направления</label><div class="zchips">${Cabinet.DIRECTIONS.map(x=>`<label class="zchip${d.dirs.includes(x.id)?' on':''}"><input type="checkbox" name="pl-dir" value="${x.id}"${d.dirs.includes(x.id)?' checked':''} onchange="pdDir('${p.id}',this)">${KI(x.ic)} ${e(x.ru)}</label>`).join('')}</div></div>
      <div class="fg full"><label class="fl">Цель курса (клиент видит)</label><input class="fi" value="${e(d.goal)}" placeholder="Например: убрать боль в пояснице и наладить сон" oninput="pdSet('${p.id}','goal',this.value)"></div>
    </div>
    ${tot?`<div class="pbar"><div style="width:${pct}%"></div></div>`:''}
  </div>

  <div class="sec-l" style="margin-top:16px">Задания на дом</div>
  <div class="entry">
    ${d.hw.length?d.hw.map((h,i)=>`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><input class="fi" style="flex:1 1 100%" value="${e(h.text)}" placeholder="Что делать" oninput="pdHw('${p.id}',${i},'text',this.value)"><input class="fi" style="flex:1" value="${e(h.freq)}" placeholder="Как часто" oninput="pdHw('${p.id}',${i},'freq',this.value)"><button class="btn btn-ic" onclick="rmHw('${p.id}',${i})" title="Убрать">✕</button></div>`).join(''):'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Заданий пока нет</div>'}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn btn-s" onclick="addHw('${p.id}')">+ Своё задание</button>${HW_PRESETS.map((h,i)=>`<span class="zchip" onclick="addHw('${p.id}',${i})">+ ${e(h.text)}</span>`).join('')}</div>
  </div>
  <div class="card-acts" style="margin:10px 0 18px"><button class="btn btn-au" onclick="savePlan('${p.id}')">Сохранить план и задания</button>${d.dirty?'<span style="font-size:12px;color:var(--amber);align-self:center">Есть несохранённые изменения</span>':''}</div>

  <div class="sec-l">Самочувствие клиента</div>
  ${ch.length?checkinBlock(ch,Array.isArray(p.homework)?p.homework.length:0):'<div class="empty-st">Клиент ещё не отмечал самочувствие в кабинете</div>'}

  <div class="sec-l" style="margin-top:18px">Итог для клиента</div>
  <div class="entry">
    <textarea class="fta" id="pl-sum" style="min-height:130px" placeholder="Нажмите «Собрать черновик», поправьте текст и сохраните" oninput="pdSet('${p.id}','sum',this.value)">${e(d.sum)}</textarea>
    <div class="card-acts" style="margin-top:8px">
      <button class="btn btn-s" onclick="draftSummary('${p.id}')"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-sparkle"/></svg> Собрать черновик</button>
      <button class="btn btn-v" onclick="saveSummary('${p.id}')">Сохранить в кабинет</button>
      ${p.client_summary_at?`<span style="font-size:12px;color:var(--text3);align-self:center">Клиент видит с ${fdts(p.client_summary_at)}</span>`:''}
    </div>
    <div style="font-size:11px;color:var(--text3);margin-top:6px">Черновик собирается из диагностик, сеансов и заданий. Клиент увидит текст только после «Сохранить в кабинет».</div>
  </div>`;
}
function spark(vals,col){
  const w=140,h=34,n=vals.length;if(n<2)return'';
  const pts=vals.map((v,i)=>`${(i/(n-1)*w).toFixed(1)},${(h-2-(Number(v)||0)/10*(h-4)).toFixed(1)}`).join(' ');
  return`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${col}" stroke-width="2" points="${pts}"/></svg>`;
}
function checkinBlock(ch,hwN){
  const asc=ch.slice(0,30).reverse(),last=ch[0];
  const row=(l,k,col)=>`<div style="display:flex;align-items:center;gap:10px;margin-bottom:4px"><span style="width:70px;font-size:12px;color:var(--text2)">${l}</span><b style="width:28px;color:${col}">${last[k]??'—'}</b>${spark(asc.map(x=>x[k]),col)}</div>`;
  return`<div class="entry">
    <div style="font-size:12px;color:var(--text3);margin-bottom:8px">Последняя отметка: ${fdt(last.created_at)} · шкала 0–10</div>
    ${row('Боль','pain','var(--red)')}${row('Сон','sleep','var(--violet)')}${row('Энергия','energy','var(--green)')}
    ${last.note?`<div class="entry-note">«${e(last.note)}»</div>`:''}
    <details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--text2)">Все отметки (${ch.length})</summary>
    <table class="ck-t"><thead><tr><th>Дата</th><th>Боль</th><th>Сон</th><th>Энергия</th>${hwN?'<th>Задания</th>':''}<th>Заметка</th></tr></thead><tbody>
    ${ch.slice(0,60).map(c=>`<tr><td>${fdts(c.created_at)}</td><td>${c.pain??''}</td><td>${c.sleep??''}</td><td>${c.energy??''}</td>${hwN?`<td>${(c.homework_done||[]).length}/${hwN}</td>`:''}<td>${e(c.note||'')}</td></tr>`).join('')}
    </tbody></table></details></div>`;
}
async function savePlan(id){
  const d=planDraft[id];if(!d)return;
  const total=parseInt(d.total,10)||null;
  const plan={total,directions:d.dirs,goal:(d.goal||'').trim()};
  const hw=d.hw.map(h=>({text:(h.text||'').trim(),freq:(h.freq||'').trim()})).filter(h=>h.text);
  const r=await sb.from('patients').update({course_plan:plan,homework:hw}).eq('id',id);
  if(r.error)return ntf('Ошибка: '+r.error.message,'err');
  delete planDraft[id];ntf('План и задания сохранены');await load(true);
}
function draftSummary(id){
  const p=gp(id);if(!p)return;const d=pd(p);
  if(d.sum.trim()&&!confirm('Заменить текущий текст черновиком?'))return;
  d.sum=Cabinet.summaryDraft({name:p.full_name,diags:pdiag(id),sessions:pses(id),plan:{total:parseInt(d.total,10)||0},homework:d.hw.filter(h=>h.text)});
  d.dirty=true;const ta=document.getElementById('pl-sum');if(ta)ta.value=d.sum;
}
async function saveSummary(id){
  const d=planDraft[id];const t=(document.getElementById('pl-sum')?.value||d?.sum||'').trim();
  const r=await sb.from('patients').update({client_summary:t||null,client_summary_at:t?new Date().toISOString():null}).eq('id',id);
  if(r.error)return ntf('Ошибка: '+r.error.message,'err');
  if(d){d.sum=t}
  ntf(t?'Итог сохранён, клиент видит его в кабинете':'Итог убран из кабинета');await load(true);
}

/* ============ 7. Экран «Сегодня» и онлайн-запись ============ */
function renderToday(){
  const el=document.getElementById('todayEl');if(!el)return;
  const now=Date.now(),tk=dayKey(now);
  const ap=appts.filter(a=>dayKey(a.start_at)===tk).sort((a,b)=>new Date(a.start_at)-new Date(b.start_at));
  const apTimes=new Set(ap.map(a=>new Date(a.start_at).getTime()));
  const cal=calToday.filter(c=>!apTimes.has(new Date(c.start_at).getTime()));
  const nb=newBookings();
  const soon=appts.filter(a=>a.status==='planned'&&new Date(a.start_at)>now&&dayKey(a.start_at)!==tk&&new Date(a.start_at)-now<3*86400000).sort((a,b)=>new Date(a.start_at)-new Date(b.start_at));
  const waiting=pats.filter(p=>unrd(p.id));
  const alerts=chk.filter(c=>new Date(c.created_at)>now-2*86400000&&(Number(c.pain)>=7||Number(c.sleep)<=3||Number(c.energy)<=3));
  const bk=appSet.booking||{},rm=appSet.reminders||{};
  const pl=id=>`<span style="cursor:pointer;color:var(--text);font-weight:700" onclick="goPat('${id}')">${e(pn(id))}</span>`;
  const sBtn=(a,k,l)=>`<button class="btn ${a.status===k?'btn-go':'btn-s'}" style="font-size:11px;padding:5px 10px" onclick="setApStatus('${a.id}','${k}')">${l}</button>`;
  el.innerHTML=`
  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px">
    <div><div style="font-family:var(--k-head);font-size:20px;font-weight:700">${e(dLong(now))}</div>
    <div style="font-size:12px;color:var(--text3)">Онлайн-запись: ${cabExtraOk?(bk.enabled?'<span style="color:var(--green)">включена</span>':'выключена'):'нужен SQL'} · Напоминания: ${cabExtraOk?(rm.enabled?'<span style="color:var(--green)">включены</span>':'выключены'):'нужен SQL'}</div></div>
    <button class="btn btn-s" onclick="openBookSettings()"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-gear"/></svg> Запись и напоминания</button>
  </div>
  ${!cabExtraOk?`<div class="entry" style="border-color:var(--amber);margin-bottom:16px">Заявки на запись и самочувствие клиентов появятся здесь. ${SQL_HINT}</div>`:''}

  ${nb.length?`<div class="sec-l">Заявки на запись (${nb.length})</div>${nb.map(r=>{const p=gp(r.patient_id);return`<div class="entry" style="border-color:rgba(201,164,92,.45)">
    <div class="entry-row"><div>${pl(r.patient_id)}<div class="entry-date">${e(dLong(r.slot_start))}, ${hm(r.slot_start)} · ${r.slot_minutes||90} мин</div>${r.note?`<div class="entry-note">«${e(r.note)}»</div>`:''}</div></div>
    <div class="card-acts" style="margin-top:8px"><button class="btn btn-go" onclick="acceptBooking('${r.id}')">Принять</button><button class="btn btn-rm" onclick="declineBooking('${r.id}')">Отклонить</button>${p&&wa(p.phone)?`<a class="btn btn-ic" href="${e(wa(p.phone))}" target="_blank"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-chat"/></svg></a>`:''}</div>
    <div style="font-size:11px;color:var(--text3);margin-top:6px">Клиент увидит ответ в чате кабинета, когда вы нажмёте кнопку.</div></div>`}).join('')}<div style="margin-bottom:16px"></div>`:''}

  <div class="sec-l">Приёмы сегодня (${ap.length+cal.length})</div>
  ${[...ap.map(a=>({t:new Date(a.start_at),a})),...cal.map(c=>({t:new Date(c.start_at),c}))].sort((x,y)=>x.t-y.t).map(({a,c})=>{if(c)return calRow(c);const p=gp(a.patient_id);return`<div class="entry"><div class="entry-row"><div><span style="font-size:16px;font-weight:800;margin-right:8px">${hm(a.start_at)}</span>${pl(a.patient_id)}${a.note?`<div style="font-size:12px;color:var(--text3)">${e(a.note)}</div>`:''}</div>
    <div style="display:flex;gap:6px">${p&&wa(p.phone)?`<a class="btn btn-ic" href="${e(wa(p.phone))}" target="_blank" title="WhatsApp"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-chat"/></svg></a>`:''}${p?.phone?`<a class="btn btn-ic" href="tel:${e(pHref(p.phone))}" title="Позвонить"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-phone"/></svg></a>`:''}</div></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${sBtn(a,'came','Пришёл')}${sBtn(a,'missed','Не пришёл')}${sBtn(a,'moved','Перенос')}<button class="btn btn-v" style="font-size:11px;padding:5px 10px" onclick="openSessMod('${a.patient_id}')">+ Сеанс</button><button class="btn btn-s" style="font-size:11px;padding:5px 10px" onclick="openDiag('${a.patient_id}')">▶ Диагностика</button></div></div>`}).join('')}
  ${!ap.length&&!cal.length?'<div class="empty-st">Сегодня приёмов нет</div>':''}

  ${alerts.length?`<div class="sec-l" style="margin-top:16px">Самочувствие: стоит обратить внимание</div>${alerts.map(c=>`<div class="entry">${pl(c.patient_id)} <span style="font-size:12px;color:var(--text3)">· ${fdt(c.created_at)}</span><div class="entry-note">Боль ${c.pain??'—'} · Сон ${c.sleep??'—'} · Энергия ${c.energy??'—'}${c.note?' · «'+e(c.note)+'»':''}</div></div>`).join('')}`:''}

  ${waiting.length?`<div class="sec-l" style="margin-top:16px">Ждут ответа в чате (${waiting.length})</div><div class="entry">${waiting.map(p=>`<div style="padding:4px 0">${pl(p.id)} <span style="font-size:12px;color:var(--text3)">· ${e(String(lmsg(p.id)?.message||'файл').slice(0,60))}</span></div>`).join('')}</div>`:''}

  ${soon.length?`<div class="sec-l" style="margin-top:16px">Ближайшие дни</div><div class="entry">${soon.slice(0,12).map(a=>`<div style="padding:4px 0"><span style="color:var(--text2);font-size:12px">${fdts(a.start_at)} ${hm(a.start_at)}</span> · ${pl(a.patient_id)}</div>`).join('')}</div>`:''}`;
}
function calRow(c){return`<div class="entry" style="opacity:.85"><span style="font-size:16px;font-weight:800;margin-right:8px">${hm(c.start_at)}</span>${e(c.title||'Событие')} <span style="font-size:11px;color:var(--text3)">· из календаря</span></div>`}
function goPat(id){selId=id;tab='overview';nav='patients';document.body.classList.add('pat-open');render()}

async function acceptBooking(rid){
  const r=bookReqs.find(x=>x.id===rid);if(!r)return;
  const start=new Date(r.slot_start),end=new Date(start.getTime()+(r.slot_minutes||90)*60000);
  const busy=appts.find(a=>a.status!=='missed'&&a.status!=='moved'&&Math.abs(new Date(a.start_at)-start)<(r.slot_minutes||90)*60000);
  if(busy&&!confirm(`На это время уже есть приём (${pn(busy.patient_id)}). Всё равно принять?`))return;
  const a=await sb.from('appointments').insert({patient_id:r.patient_id,start_at:start.toISOString(),end_at:end.toISOString(),status:'planned',note:'Онлайн-запись'+(r.note?': '+r.note:'')});
  if(a.error)return ntf(a.error.message,'err');
  const u=await sb.from('booking_requests').update({status:'accepted'}).eq('id',rid);
  if(u.error)return ntf(u.error.message,'err');
  await sb.from('messages').insert({patient_id:r.patient_id,author:'doctor',message:`✅ Запись подтверждена: ${start.toLocaleDateString('ru',{day:'numeric',month:'long'})}, ${hm(start)}. Жду вас!`});
  const p=gp(r.patient_id),fmt=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const gcal=`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Массаж: '+(p?.full_name||''))}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent('Онлайн-запись из кабинета клиента'+(r.note?'\n'+r.note:''))}`;
  await load(true);
  cabModal('acceptMod','Запись принята',`<div style="font-size:13px;line-height:1.6;color:var(--text2)"><b style="color:var(--text)">${e(p?.full_name||'')}</b> · ${e(dLong(start))}, ${hm(start)}<br>Приём добавлен в CRM, клиент видит подтверждение в чате кабинета.<br>Чтобы время было занято и в вашем Google Календаре, добавьте событие:</div>`,
    `<a class="btn btn-v" href="${e(gcal)}" target="_blank" rel="noopener" onclick="closeMod('acceptMod')"><svg class="k-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-calendar"/></svg> Добавить в Google Календарь</a><button class="btn btn-s" onclick="closeMod('acceptMod')">Готово</button>`);
}
async function declineBooking(rid){
  const r=bookReqs.find(x=>x.id===rid);if(!r)return;
  const txt=prompt('Сообщение клиенту в чат кабинета (можно изменить):','К сожалению, это время уже занято. Напишите, пожалуйста, какое время вам ещё удобно.');
  if(txt===null)return;
  const u=await sb.from('booking_requests').update({status:'declined'}).eq('id',rid);
  if(u.error)return ntf(u.error.message,'err');
  if(txt.trim())await sb.from('messages').insert({patient_id:r.patient_id,author:'doctor',message:txt.trim()});
  ntf('Заявка отклонена');await load(true);
}

function openBookSettings(){
  if(!cabExtraOk)return ntf(SQL_HINT,'err');
  const b={enabled:false,days:[1,2,3,4,5,6],start:'10:00',end:'19:00',step:90,lead_hours:12,horizon_days:14,...(appSet.booking||{})};
  const r={enabled:false,day_before:true,hours_before:2,...(appSet.reminders||{})};
  const hasKey=!!(appSet.push&&appSet.push.public_key);
  const body=`
  <div class="sec-l">Онлайн-запись из кабинета</div>
  <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:10px"><input type="checkbox" id="bs-on"${b.enabled?' checked':''}> Клиенты могут сами выбрать свободное время</label>
  <div class="fields">
    <div class="fg full"><label class="fl">Рабочие дни</label>${zchips('bs-day',DOW.map((d,i)=>({id:String(i+1),ru:d,ic:''})),b.days.map(String))}</div>
    <div class="fg"><label class="fl">С</label><input class="fi" type="time" id="bs-start" value="${e(b.start)}"></div>
    <div class="fg"><label class="fl">До</label><input class="fi" type="time" id="bs-end" value="${e(b.end)}"></div>
    <div class="fg"><label class="fl">Длина сеанса, мин</label><input class="fi" type="number" min="30" step="15" id="bs-step" value="${e(b.step)}"></div>
    <div class="fg"><label class="fl">Не раньше чем за, часов</label><input class="fi" type="number" min="0" id="bs-lead" value="${e(b.lead_hours)}"></div>
    <div class="fg"><label class="fl">На сколько дней вперёд</label><input class="fi" type="number" min="1" max="60" id="bs-hor" value="${e(b.horizon_days)}"></div>
  </div>
  <div style="font-size:11px;color:var(--text3);margin:6px 0 14px">Занятое время берётся из приёмов в CRM и из вашего Google Календаря. Каждую заявку вы принимаете или отклоняете сами.</div>
  <div class="sec-l">Напоминания клиентам на телефон</div>
  <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:8px"><input type="checkbox" id="rm-on"${r.enabled?' checked':''}> Включить напоминания</label>
  <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:8px"><input type="checkbox" id="rm-day"${r.day_before?' checked':''}> За день до сеанса</label>
  <div class="fields"><div class="fg"><label class="fl">И за сколько часов</label><input class="fi" type="number" min="0" max="12" id="rm-hours" value="${e(r.hours_before)}"></div></div>
  <div style="font-size:11px;color:var(--text3);margin-top:6px;line-height:1.5">Приходят только тем, кто сам включил напоминания в своём кабинете (сейчас: ${Object.keys(pushBy).length}). ${hasKey?'Ключ для уведомлений готов.':'Ключ для уведомлений создастся при первой проверке напоминаний на GitHub.'}</div>`;
  cabModal('bookSetMod','Запись и напоминания',body,`<button class="btn btn-v" onclick="saveBookSettings()">Сохранить</button><button class="btn btn-s" onclick="closeMod('bookSetMod')">Отмена</button>`);
}
async function saveBookSettings(){
  const g=x=>document.getElementById(x);
  const old=appSet.booking||{};
  const booking={...old,enabled:g('bs-on').checked,days:zvals('bs-day').map(Number).sort(),start:g('bs-start').value||'10:00',end:g('bs-end').value||'19:00',step:Math.max(30,parseInt(g('bs-step').value,10)||90),lead_hours:Math.max(0,parseInt(g('bs-lead').value,10)||0),horizon_days:Math.min(60,Math.max(1,parseInt(g('bs-hor').value,10)||14))};
  const reminders={...(appSet.reminders||{}),enabled:g('rm-on').checked,day_before:g('rm-day').checked,hours_before:Math.max(0,parseInt(g('rm-hours').value,10)||0)};
  if(booking.start>=booking.end)return ntf('Время «до» должно быть позже «с»','err');
  const r=await sb.from('app_settings').upsert([{key:'booking',value:booking},{key:'reminders',value:reminders}],{onConflict:'key'});
  if(r.error)return ntf('Ошибка: '+r.error.message,'err');
  closeMod('bookSetMod');ntf('Настройки сохранены');await load(true);
}

/* ---------- стили ---------- */
(function(){
  const st=document.createElement('style');
  st.textContent=`.zchips{display:flex;flex-wrap:wrap;gap:6px}
.zchip{display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:999px;border:1px solid var(--border2);background:var(--surface2);color:var(--text2);font-size:12px;cursor:pointer;user-select:none}
.zchip input{display:none}.zchip.on{background:var(--violet-d);border-color:rgba(201,164,92,.5);color:#d8b670}
.dir-pill{font-size:11px;padding:3px 9px;border-radius:999px;background:var(--gold-d);color:var(--gold)}
.zone-pill{font-size:11px;padding:3px 9px;border-radius:999px;background:var(--surface2);color:var(--text2);border:1px solid var(--border2)}
.pbar{height:8px;border-radius:6px;background:var(--surface2);overflow:hidden}.pbar>div{height:100%;background:linear-gradient(90deg,var(--violet),var(--green))}
.ck-t{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}.ck-t th,.ck-t td{text-align:left;padding:5px 6px;border-bottom:1px solid var(--border)}.ck-t th{font-size:10px;color:var(--text3);text-transform:uppercase}`;
  document.head.appendChild(st);
})();
