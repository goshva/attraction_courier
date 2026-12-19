import {icon as I} from './icons.js'
const $=s=>document.querySelector(s), root=$('#root'), modal=$('#modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const n=(x,d=0)=>Number(x).toLocaleString('ru-RU',{maximumFractionDigits:d}),rub=x=>n(x)+' ₽',pct=x=>x==null?'—':n(x*100,1)+'%',pad=x=>String(x).padStart(2,'0')
const date=d=>new Date(d.slice(0,10)+'T12:00:00Z'),iso=d=>d.toISOString().slice(0,10),shift=(d,i)=>iso(new Date(+date(d)+i*86400000))
const pretty=(d,opt={day:'numeric',month:'short'})=>date(d).toLocaleDateString('ru-RU',{...opt,timeZone:'UTC'}).replace(' г.','')
const nav={dashboard:['Дашборд','grid'],board:['Канбан-доска','board'],calendar:['Календарь','cal'],media:['Площадки','meg']}
const labels={todo:'К выполнению',doing:'В работе',blocked:'Заблокировано',done:'Готово',future:'По расписанию'}
let S,key=localStorage.getItem('pilot')||'',page,month,day,network='Все',activeOnly=false,query='',owner='',late=false,drag,toastTimer,lastLoad=0
function toast(msg){$('#notice').textContent=msg;$('#notice').classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#notice').classList.remove('on'),3200)}
async function api(params='',body){
 const res=await fetch('/api?pilot='+encodeURIComponent(key)+params,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 const data=await res.json();if(!res.ok)throw Error(data.error);return data
}
async function load(silent=false){
 const i=++lastLoad
 try{
 const x=await api()
 if(i!==lastLoad||silent&&(modal.open||drag||document.activeElement.matches('input,select,textarea')))return
 if(silent&&JSON.stringify(S)===JSON.stringify(x))return
 S=x;key=S.key;localStorage.setItem('pilot',key)
 day??=S.now.slice(0,10)<S.pilot.start?S.pilot.start:S.now.slice(0,10);month??=day.slice(0,7)+'-01'
 render()
 }catch(e){if(!S&&key){key='';return load()}toast(e.message)}
}
async function save(action,b){
 const result=await api('&action='+action,b)
 if(action==='new'){key=result.key;reset()}
 modal.close();await load();count();toast(action==='new'?'Пилот создан':'Изменения сохранены')
}
function reset(){month=day=null;owner=query='';network='Все';activeOnly=late=false}
const opt=(k,name,v)=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(name)}</option>`
const btn=(act,label,ic='',cls='')=>`<button type="button" data-act="${act}" class="${cls}" title="${esc(label||act)}">${ic?I(ic):''}${label}</button>`
const sum=(a,f)=>a.reduce((v,x)=>v+f(x),0)
const tag=t=>`<span class="tag ${t}"><i></i>${labels[t]}</span>`
const today=()=>S.now.slice(0,10)
const overdue=t=>t.due<S.now&&t.status!=='done'
const due=t=>(t.due.slice(0,10)===today()?'Сегодня':pretty(t.due))+', '+t.due.slice(11)
const empty=t=>`<div class="empty">${t}</div>`
function render(){
 page=Object.hasOwn(nav,location.hash.slice(1))?location.hash.slice(1):'dashboard'
 const done=S.tasks.filter(t=>t.status==='done').length
 root.innerHTML=`<aside><div class="brand"><svg width="34" height="36" viewBox="0 0 36 36" fill="none"><circle cx="17" cy="18" r="6" fill="#53e2b7"/><ellipse cx="17" cy="18" rx="17" ry="10" transform="rotate(-44 17 18)" stroke="#53e2b7" stroke-width="2.7"/><circle cx="29" cy="7" r="3.7" fill="#fff"/></svg>Притяжение</div>
 <div class="cap">Пилот</div>
 <label class="switch">${I('pin')}<select id="pilot" aria-label="Пилот">${opt('demo','Москва · Юг',key)}${S.pilots.map(p=>opt(String(p.id),p.name,key)).join('')}</select>${I('down',15)}</label>
 ${btn('new','Новый пилот','plus','addpilot')}
 <div class="cap">Управление</div><nav>${Object.entries(nav).map(([k,[name,ic]])=>`<a href="#${k}" class="${page===k?'selected':''}">${I(ic,19)}${name}${k==='board'?`<b>${S.tasks.length-done}</b>`:''}</a>`).join('')}</nav>
 <div class="sidebottom"><div class="sync"><i></i>Планировщик активен</div>
 <div class="profile"><b>ЭФ</b><div>Эльмар Федотов<small>Руководитель</small></div></div></div></aside><div class="shade" data-act="menu"></div>
 <main><header>${btn('menu','Меню','menu','menubtn')}<div class="crumb">${esc(S.pilot.name)} ${I('right',14)} <strong>${nav[page][0]}</strong></div>${key==='demo'?'<span class="demo">Демо</span>':''}<div class="date">${I('cal',16)}${pretty(today(),{day:'numeric',month:'long',year:'numeric'})}</div></header>
 <div class="content"><section class="title"><div><h1>${page==='dashboard'?'Обзор пилота':page==='media'?'Рекламные площадки':nav[page][0]}</h1><p>${esc(S.pilot.area)} &nbsp;·&nbsp; ${pretty(S.pilot.start)} – ${pretty(shift(S.pilot.start,4))} &nbsp;·&nbsp; МСК</p></div><div class="actions">${btn('settings','Параметры','settings')}${btn('task','Новая задача','plus','primary')}</div></section>
 <div id="view">${({dashboard,board,calendar,media})[page]()}</div></div></main>`
}
function metrics(){
 const p=S.settings,m=S.media,ad=sum(m,x=>x.qty*x.price),ads=ad+Math.ceil(ad*p.reserve/100),total=ads+p.labor+p.services,leads=sum(m,x=>x.qty*x.leads),fresh=leads*(1-p.duplicates/100),starts=fresh*p.conversion/100
 const scenarios=[[.05,.5],[p.conversion/100,p.retention/100],[.16,.85]].map(([c,h])=>[1,1+h,1+h+h*h].map(k=>total?fresh*c*p.margin*k/total-1:null))
 return {p,m,ad,ads,total,leads,fresh,starts,scenarios}
}
const colors=['#ef925e','#0ca984','#7365e5']
function plot(series){
 if(series[0][0]===null)return empty('Для расчёта ROI укажите бюджет')
 const lo=Math.min(0,...series.flat()),hi=Math.max(.01,...series.flat()),step=Math.max(.25,Math.ceil((hi-lo)/1.25)*.25),min=Math.floor(lo/step)*step,max=Math.ceil(hi/step)*step
 const y=v=>18+(max-v)/(max-min)*180,xx=[76,310,544]
 let svg=''
 for(let i=min;i<=max+1e-7;i+=step)svg+=`<path d="M63 ${y(i)}H558" stroke="${Math.abs(i)<.001?'#aab8c8':'#e5eaf1'}" stroke-dasharray="${Math.abs(i)<.001?'0':'4 4'}"/><text x="51" y="${y(i)+4}" text-anchor="end">${n(i*100)}%</text>`
 xx.forEach((x,i)=>svg+=`<text x="${x}" y="223" text-anchor="middle">${30*(i+1)} дней</text>`)
 series.forEach((a,i)=>{
 const col=colors[i],pts=a.map((v,j)=>xx[j]+','+y(v)).join(' ')
 svg+=`<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`
 a.forEach((v,j)=>svg+=`<circle cx="${xx[j]}" cy="${y(v)}" r="5" fill="white" stroke="${col}" stroke-width="3"><title>${pct(v)}</title></circle>`)
 })
 return `<svg class="plot" viewBox="0 0 590 235" role="img" aria-label="Прогноз окупаемости">${svg}</svg>`
}
const dot=c=>`<i style="background:${c}"></i>`
function dashboard(){
 const {p,m,ads,total,leads,fresh,starts,scenarios:s}=metrics(),waiting=S.tasks.filter(x=>x.status!=='done')
 const budget=[['Работа и бот',p.labor,'#0ca984'],['Размещения',ads,'#7365e5'],['Сервисы',p.services,'#f6b859']]
 const actual=sum(S.groups,x=>x.headcount)
 return `<div class="kpis">${[['Бюджет пилота',rub(total),'wallet','С резервом '+p.reserve+'% на рекламу'],['Заявки',n(leads),'people','Прогноз на 5 дней'],['Первые выходы',n(starts,1),'user','Прогноз до 14-го дня'],['ROI за 90 дней',pct(s[1][2]),'trend','Базовый сценарий']].map(([l,value,ic,sub],i)=>`<article><div class="kname">${l}<span class="tile c${i}">${I(ic,19)}</span></div><strong class="big ${i===3&&s[1][2]>0?'green':''}">${value}</strong><small>${sub}</small></article>`).join('')}</div>
 <div class="panels"><article class="line"><div class="row"><h2>Окупаемость пилота</h2>${btn('scenarios','Все расчёты','arrow','linkbtn')}</div>
 <div class="legend">${['Пессимистичный','Базовый','Оптимистичный'].map((x,i)=>`<span>${dot(colors[i])}${x}</span>`).join('')}</div>${plot(s)}</article>
 <article><h2>Структура бюджета</h2><div class="ring" style="background:${total?`conic-gradient(#0ca984 0 ${p.labor/total*100}%,#7365e5 0 ${(p.labor+ads)/total*100}%,#f6b859 0)`:'#e7ebef'}"><div><small>Всего</small><b>${rub(total)}</b></div></div>
 ${budget.map(([l,v,c])=>`<div class="cost">${dot(c)}${l}<b>${rub(v)}</b></div>`).join('')}</article>
 <article><div class="row"><h2>Текущие задачи</h2><a class="linkbtn" href="#board">На доску ${I('arrow',16)}</a></div>
 ${waiting.slice(0,5).map(t=>`<button class="taskrow" data-act="open:${t.id}"><div>${esc(t.title)}<small class="${overdue(t)?'red':''}">${due(t)} · ${esc(t.owner)}</small></div>${tag(t.status)}</button>`).join('')||empty('Нет открытых задач')}</article>
 <article><h2>Воронка привлечения</h2><p>Базовый прогноз</p>${[['Все заявки',leads],['Новые кандидаты',fresh],['Первые выходы',starts]].map(([x,y],i)=>`<div class="step"><div class="row">${x}<b>${n(y,1)}</b></div><div class="track"><div style="width:${leads?y/leads*100:0}%;background:${['#8478ea','#4e9edb','#0ca984'][i]}"></div></div></div>`).join('')}<div class="row total">Цена выхода <b>${starts?rub(total/starts):'—'}</b></div></article></div>
 <article class="facts"><div class="row"><h2>Фактические результаты</h2>${btn('cohort','Внести выходы','plus')}</div>
 <div class="row"><a href="#media">Расходы · ${rub(sum(m,x=>x.spent))}</a><span>Заявки · ${sum(m,x=>x.replies)}</span><span>Новые · ${sum(m,x=>x.replies-x.duplicates)}</span><b>Вышли · ${actual}</b></div>
 ${S.groups.map(g=>`<p>${pretty(g.first_shift)} · ${esc(g.store)} · ${esc(g.source)} · ${g.headcount} чел.</p>`).join('')}</article>`
}
function board(){
 const list=S.tasks.filter(t=>(!owner||t.owner===owner)&&(!late||overdue(t)))
 return `<div class="toolbar"><select id="owner">${opt('','Все ответственные',owner)}${[...new Set(S.tasks.map(t=>t.owner))].map(x=>opt(x,x,owner)).join('')}</select>${btn('late','Просроченные','clock',late?'chosen':'')}${btn('cohort','Внести выходы','user')}</div>
 <div class="lanes">${Object.keys(labels).slice(0,4).map((k,i)=>{
 const items=list.filter(t=>t.status===k)
 return `<section class="lane" data-lane="${k}"><h3>${dot(['#8090a6','#7365e5','#ee8052','#0ca984'][i])}${labels[k]} <b>${items.length}</b></h3>${items.map(t=>`<button draggable="${k!=='done'}" class="ticket" data-id="${t.id}" data-act="open:${t.id}"><small>#${t.id} ${t.day?I('cycle',14):''}</small><strong>${esc(t.title)}</strong>
 ${t.store?`<p>${esc(t.store)} · ${esc(t.source)}</p>`:''}${t.note?`<p>${esc(t.note)}</p>`:''}
 <span class="person">${esc(t.owner)}</span><small class="${overdue(t)?'red':''}">${I('clock',14)} ${due(t)}</small></button>`).join('')||empty('Нет задач')}</section>`
 }).join('')}</div>`
}
function events(){return [...S.tasks,...S.future].sort((a,b)=>a.due.localeCompare(b.due)||a.planned.localeCompare(b.planned))}
function calendar(){
 const first=shift(month,-((date(month).getUTCDay()+6)%7)),all=events()
 return `<div class="toolbar">${btn('prev','Назад','left')}<h2>${pretty(month,{month:'long',year:'numeric'})}</h2>${btn('next','Вперёд','right')}${btn('today','Сегодня')}${btn('rules','Расписание','cycle')}</div>
 <div class="calendar"><article><div class="months">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<strong>${x}</strong>`).join('')}${Array.from({length:42},(_,i)=>{
 const d=shift(first,i),a=all.filter(x=>x.due.slice(0,10)===d)
 return `<button class="day ${d===day?'chosen':''} ${d===today()?'today':''} ${d.slice(0,7)!==month.slice(0,7)?'muted':''}" data-act="day:${d}"><b>${Number(d.slice(-2))}</b>${a.length?`<span>${a.length}<em> ${a.length===1?'задача':a.length>=2&&a.length<=4?'задачи':'задач'}</em></span><div>${[...new Set(a.map(x=>x.status))].map(x=>`<i class="${x}"></i>`).join('')}</div>`:''}</button>`
 }).join('')}</div><p>Включая будущие задачи. Сроки по Москве.</p></article>
 <article><h2>${pretty(day,{day:'numeric',month:'long'})}</h2>${all.map((t,i)=>t.due.startsWith(day)?`<button class="event" data-act="event:${i}"><small>${t.planned.slice(11)} – ${t.due.slice(11)} ${tag(t.status)}</small>${esc(t.title)}${t.store?' · '+esc(t.store):''}</button>`:'').join('')||empty('Задач на этот день нет')}</article></div>`
}
function media(){
 return `<div class="toolbar"><label class="search">${I('search')}<input id="query" placeholder="Название или метка" value="${esc(query)}"></label><select id="network">${['Все','MAX','ВК','Telegram','Вакансии'].map(t=>opt(t,t==='Все'?'Все платформы':t,network)).join('')}</select>${btn('active','В плане','check',activeOnly?'chosen':'')}<span id="count"></span></div><div class="cards">${cards()}</div>`
}
function filtered(){
 return S.media.filter(m=>(network==='Все'||network===m.network)&&(!activeOnly||m.qty)&&[m.name,m.tag,m.format].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>Number(!!b.qty)-Number(!!a.qty))
}
function cards(){
 return filtered().map(m=>`<article class="media"><div class="row"><strong class="brandmark">${m.network}</strong>${m.qty?`<span class="tag done">В плане × ${m.qty}</span>`:''}</div><h3>${esc(m.name)}</h3><p>${esc(m.format)} · ${esc(m.tag)}</p><div class="row stats"><div><small>${m.tag==='job_1'?'Лимит':'Цена'}</small>${rub(m.price)}</div><div><small>${m.reach?'Охват':'Заявки / ед.'}</small>${n(m.reach||m.leads,2)}</div><div><small>Расход</small>${rub(m.spent)}</div></div>
 <div class="row"><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Открыть ${I('link',14)}</a>${btn('media:'+m.tag,'Карточка','right')}</div></article>`).join('')||empty('Нет совпадений')
}
function count(){if($('#count'))$('#count').textContent=filtered().length+' из '+S.media.length}
const field=(name,title,value='',type='text',attrs='')=>`<label>${title}<input name="${name}" type="${type}" value="${esc(value)}" required ${attrs}></label>`
const number=(name,title,value,step='0.01',max=1e8)=>field(name,title,value,'number',`min="0" max="${max}" step="${step}"`)
const area=(name,title,value='',req='')=>`<label>${title}<textarea name="${name}" ${req} maxlength="1000">${esc(value)}</textarea></label>`
const hidden=(k,v)=>`<input type="hidden" name="${k}" value="${esc(v)}">`
function panel(title,body,action,submit='Сохранить'){
 modal.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${btn('close','Закрыть','close','close')}</div><form data-action="${action||''}">${body}<div class="err" role="alert"></div>${action?`<button class="primary">${submit}</button>`:''}</form>`
 modal.showModal();modal.scrollTop=0
}
function detail(t,status){
 let history=t.id?'<div id="history"></div>':''
 panel(t.title,`${tag(t.status)}<p>${esc(t.owner)} · ${due(t)} МСК</p>${t.store?`<p>${esc(t.store)} · ${esc(t.source)}</p>`:''}<div class="info">${esc(t.criteria)}</div>${t.id&&t.status!=='done'?hidden('id',t.id)+`<label>Статус<select name="status">${Object.entries(labels).slice(0,4).map(([k,l])=>opt(k,l,status||t.status)).join('')}</select></label>`+area('note','Результат или причина блокировки',status&&status!==t.status?'':t.note):''}${history}`,t.id&&t.status!=='done'?'status':'')
 const h=$('#history')
 if(h)api('&task='+t.id).then(items=>h.innerHTML=items.length?'<b>История</b>'+items.map(x=>`<p>${pretty(x.changed)} ${x.changed.slice(11)} · ${labels[x.status]}<br>${esc(x.note)}</p>`).join(''):'').catch(e=>toast(e.message))
}
function action(code){
 const [act,id]=code.split(':'),p=S.settings
 switch(act){
 case 'menu':document.body.classList.toggle('menu');return
 case 'close':modal.close();return
 case 'new':return panel('Новый пилот',field('name','Название')+field('area','Районы или дарксторы')+field('start','Первый день',today(),'date')+'<p>Стартовый медиаплан и бюджет будут скопированы из расчёта. Данные демо не переносятся.</p>','new','Создать пилот')
 case 'task':return panel('Новая задача',field('title','Название')+field('owner','Ответственный','Привлечение')+field('due','Срок по Москве',shift(today(),1)+'T12:00','datetime-local')+'<label>Повторять<select name="interval"><option value="0">Не повторять</option><option value="1">Ежедневно</option><option value="7">Еженедельно</option></select></label><label id="repeat" style="display:none">Всего задач в серии<input name="repeat" min="2" max="90" step="1" type="number" value="5" required>Последующие задачи попадут на доску за сутки до срока.</label>'+area('criteria','Что должно быть сделано','','required'),'task','Создать задачу')
 case 'open':return detail(S.tasks.find(x=>x.id==id))
 case 'event':return detail(events()[id])
 case 'late':late=!late;break
 case 'active':activeOnly=!activeOnly;break
 case 'today':day=today();month=day.slice(0,7)+'-01';break
 case 'prev':case 'next':month=shift(month,act==='prev'?-1:32).slice(0,7)+'-01';day=month;break
 case 'day':day=id;month=id.slice(0,7)+'-01';break
 case 'rules':return panel('Периодические задачи',S.rules.map(r=>`<div class="event"><b>${esc(r.title)}</b><p>${r.owner} · ${r.at} – ${r.due}</p><small>${r.scope==='pilot'?'Дни пилота':'Дней после выхода'} · ${r.days.join(', ')}</small></div>`).join(''))
 case 'cohort':return panel('Первые выходы',field('date','Дата первой смены',today(),'date')+field('store','Даркстор')+`<label>Источник<select name="source">${S.media.map(m=>opt(m.tag,m.tag+' · '+m.name)).join('')}</select></label>`+field('count','Новых курьеров',1,'number','min="1"')+'<p>Одна запись на дату, точку и источник за дни 1–14. В календаре появятся проверки через 30, 60 и 90 дней.</p>','cohort')
 case 'settings':return panel('Параметры пилота',`<p>${esc(S.pilot.name)} · ${key==='demo'?'Демонстрационная база':'Рабочий пилот'}</p><div class="fields">${number('labor','Работа и бот, ₽',p.labor)}${number('services','Сервисы, ₽',p.services)}${number('reserve','Резерв рекламы, %',p.reserve,.01,100)}${number('margin','Вклад за 30 дней, ₽',p.margin)}${number('duplicates','Дубли, %',p.duplicates,.01,100)}${number('conversion','Выходы, %',p.conversion,.01,100)}${number('retention','Удержание, %',p.retention,.01,100)}</div><p>Прогноз зависит от выбранных размещений. Изменения действуют только в этом пилоте.</p>`,'settings')
 case 'media':{
 const m=S.media.find(m=>m.tag===id)
 return panel(m.name,hidden('tag',id)+`<p>${m.network} · ${m.tag} · ${esc(m.format)}</p><div class="info">${esc(m.description)} <a href="${esc(m.ref)}" target="_blank" rel="noopener noreferrer">Источник цены ↗</a></div><b>План</b><div class="fields">${number('qty','Количество',m.qty,1,10000)}${number('price','Цена за единицу, ₽',m.price)}${number('leads','Заявки за единицу',m.leads,'any')}</div><b>Факт за весь пилот</b><div class="fields">${number('spent','Расходы, ₽',m.spent)}${number('replies','Заявки',m.replies,1)}${number('duplicates','Дубли',m.duplicates,1)}</div>${area('note','Комментарий',m.note)}`,'media')}
 case 'scenarios':{
 const {scenarios,p,starts,total}=metrics()
 return panel('Окупаемость пилота',`<p>Бюджет ${rub(total)}. Вклад на активного курьера за 30 дней — ${rub(p.margin)}.</p>${scenarios.map((a,i)=>`<div class="info"><b>${['Пессимистичный','Базовый','Оптимистичный'][i]}</b><p>Выходы ${[5,p.conversion,16][i]}% · Удержание ${[50,p.retention,85][i]}%</p>${a.map((x,j)=>`<div class="row"><span>${30*(j+1)} дней</span><b>${pct(x)}</b><span>${x===null?'—':rub(x*total)}</span></div>`).join('')}</div>`).join('')}<p>Периоды считаются с первой смены. Расходы учтены один раз, без продления сервисов. Прогнозные допущения требуют проверки.</p>`)}
 }
 render();count()
}
document.addEventListener('click',ev=>{
 const el=ev.target.closest('[data-act]')
 if(el)action(el.dataset.act)
 if(ev.target.closest('a'))document.body.classList.remove('menu')
})
root.onchange=e=>{
 const {id,value}=e.target
 if(id==='pilot'){key=value;reset();document.body.classList.remove('menu');load();return}
 if(id==='query')return
 if(id==='network')network=value
 if(id==='owner')owner=value
 render();count()
}
root.oninput=e=>{if(e.target.id==='query'){query=e.target.value;$('.cards').innerHTML=cards();count()}}
modal.onchange=e=>{if(e.target.name==='interval')$('#repeat').style.display=e.target.value==='0'?'none':'grid'}
modal.onsubmit=async ev=>{
 ev.preventDefault();const form=ev.target,b=Object.fromEntries(new FormData(form))
 for(const input of form.querySelectorAll('input[type=number]'))b[input.name]=input.valueAsNumber
 if(b.id)b.id=Number(b.id)
 const submit=form.querySelector('button');if(!submit)return
 submit.disabled=true
 try{await save(form.dataset.action,b)}catch(e){form.querySelector('.err').textContent=e.message;submit.disabled=false}
}
root.ondragstart=e=>{drag=e.target.dataset.id;e.dataTransfer.setData('text/plain',drag)}
root.ondragend=()=>{drag=null;document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))}
root.ondragover=e=>{const col=e.target.closest('.lane');if(col&&drag){e.preventDefault();col.classList.add('over')}}
root.ondragleave=e=>e.target.closest('.lane')?.classList.remove('over')
root.ondrop=e=>{
 e.preventDefault();const col=e.target.closest('.lane'),t=S.tasks.find(t=>t.id==drag)
 if(!t||!col||t.status===col.dataset.lane)return
 const status=col.dataset.lane
 if(status==='done'||status==='blocked')detail(t,status)
 else save('status',{id:t.id,status,note:t.note}).catch(e=>toast(e.message))
}
onhashchange=()=>{if(S){render();count()}window.scrollTo(0,0)}
await load();count()
setInterval(()=>load(true).then(count),30000)
