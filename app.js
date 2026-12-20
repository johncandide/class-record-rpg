const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog'),form=$('form'),key='ClassRecordRPG1',id=()=>crypto.randomUUID(),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const statuses={UNCHECKED:'Not checked',PRESENT:'Present',UNEXCUSED:'Absent',LATE:'Late',EXCUSED:'Excused'}
function check(x){if(!x)throw Error('Invalid or incompatible record. No changes saved.')}
function ids(a){check(Array.isArray(a));let s=new Set;for(let x of a){check(typeof x.id==='string'&&x.id&&!s.has(x.id));s.add(x.id)}return s}
function validate(b){
 check(b.format==='ClassRecordRPG'&&b.version===1);ids(b.classes)
 for(let c of b.classes){
 check((c.emblem==null||typeof c.emblem==="string")&&typeof c.section==='string'&&c.section.trim());let students=ids(c.students);ids(c.sessions);ids(c.factions??=[])
 for(let s of c.students)check([s.firstName,s.lastName,s.number].every(v=>typeof v==='string'))
 let dates=new Set
 for(let t of c.sessions){check(typeof t.date==="string"&&/^\d{4}-\d\d-\d\d$/.test(t.date)&&new Date(t.date).toISOString().slice(0,10)===t.date&&!dates.has(t.date)&&typeof t.marks==='object'&&!Array.isArray(t.marks));dates.add(t.date);for(let [k,v] of Object.entries(t.marks))check(students.has(k)&&typeof v==="string"&&Object.hasOwn(statuses,v))}
 for(let f of c.factions){ids(f.groups);check(f.purpose.trim()&&Number.isInteger(f.size)&&f.size>0&&f.groups.length&&['RANDOM','MANUAL'].includes(f.assignment)&&['GROUP_COUNT','MEMBERS_PER_GROUP'].includes(f.sizing));let seen=new Set;for(let g of f.groups){check(g.name.trim()&&Array.isArray(g.studentIds));for(let k of g.studentIds){check(students.has(k)&&!seen.has(k));seen.add(k)}}}
 }return b
}
let raw=localStorage.getItem(key),book=validate(JSON.parse(raw)||{format:'ClassRecordRPG',version:1,classes:[]}),idx=-1,tab=0,archive=false,day=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
function save(next=book){
 if(mode!=="legacy")return change(next)
 try{check(localStorage.getItem(key)===raw);let data=JSON.stringify(validate(next));localStorage.setItem(key,data);raw=data;book=next;render();return true}
 catch(e){alert(e.message+' Check storage and reload if another window changed records.');location.reload();return false}
}
onstorage=e=>{if(e.key===key&&mode==='legacy')location.reload()}
function edit(title,fields,obj,done,extra=''){
 $('section').innerHTML='<h3>'+title+'</h3>'+fields.map(([k,l,r])=>'<label>'+l+'<input name="'+k+'" value="'+esc(obj[k])+'" '+(r?'required pattern=".*\\S.*"':'')+'></label>').join('')+extra
 form.onsubmit=e=>{e.preventDefault();let v=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));if(done(v)!==false)dialog.close()};dialog.showModal()
}
$('#cancel').onclick=()=>dialog.close()
const party=[['section','Section',1],['courseName','Course'],['courseCode','Code'],['semester','Semester'],['year','School year'],['schedule','Schedule'],['room','Room']]
const profile=[['firstName','First name',1],['middleName','Middle name'],['lastName','Last name',1],['number','Student number',1],['email','Email'],['contact','Contact'],['program','Program'],['city','City'],['province','Province'],['school','School'],['notes','Notes']]
const name=s=>esc([s.lastName,[s.firstName,s.middleName].filter(Boolean).join(' ')].join(', '))
function photo(s){
 for(let [k,v] of Object.entries(s)){
  if(!/photo|picture|image|avatar|portrait/i.test(k)||typeof v!=='string'||!v.trim())continue
  v=v.trim()
  if(/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(v))return v
  if(/^(\/9j\/|iVBOR|UklGR)/.test(v))return 'data:image/'+(v.startsWith('/')?'jpeg':v.startsWith('i')?'png':'webp')+';base64,'+v
  try{
   let u=new URL(v)
   if(u.protocol!=='https:')continue
   if(['drive.google.com','docs.google.com'].includes(u.hostname)){
    let fid=u.searchParams.get('id')||u.pathname.match(/\/d\/([\w-]+)/)?.[1]
    if(fid&&/^[\w-]+$/.test(fid))return 'https://drive.google.com/thumbnail?sz=w640&id='+fid
   }
   if(u.hostname.endsWith('.googleusercontent.com'))return u.href
  }catch{}
 }
 return ''
}
function portrait(s,big=false){
 const src=photo(s),size=big?144:52
 return '<span style="display:inline-grid;grid-template:100% / 100%;place-items:center;background:#493858;border-radius:12px;overflow:hidden;width:'+size+'px;height:'+size+'px;vertical-align:middle;'+(big?'':'float:left;margin-right:12px;')+'"><span style="grid-area:1/1">'+esc((s.firstName[0]||'')+(s.lastName[0]||''))+'</span>'+(src?'<img referrerpolicy="no-referrer" alt="" loading="lazy" style="grid-area:1/1;width:100%;min-width:0;min-height:0;object-fit:cover;width:100%;height:100%;image-rendering:auto;background:#493858" '+(fileFor(s)?'data-pic="'+esc(fileFor(s))+'"':'src="'+esc(src)+'"')+' onerror="this.hidden=true">':'')+'</span>'
}
function inspectMember(c,s,editMember){
 const panel=document.createElement('dialog')
 panel.style.maxHeight='88dvh'
 let history=[...c.sessions].sort((a,b)=>b.date.localeCompare(a.date)).filter(t=>t.marks[s.id]&&t.marks[s.id]!=='UNCHECKED')
 let n=history.filter(t=>t.marks[s.id]==='UNEXCUSED').length
 panel.innerHTML='<nav><button id="back">Close</button><span class=grow></span><button class=gold id="modify">Edit profile</button></nav><center>'+portrait(s,true)+'<small style="display:block" id="photoNote"></small><h2>'+name(s)+'</h2>'+esc(c.section)+' · '+esc(s.number)+'</center><h3>'+n+' unexcused absence'+(n===1?'':'s')+'</h3>'+profile.slice(4).filter(([k])=>s[k]).map(([k,l])=>'<p><small>'+l+'</small><br>'+esc(s[k])+'</p>').join('')+'<h3>Attendance history</h3>'+(history.map(t=>'<div class=row><span class=grow>'+esc(t.date)+'</span>'+statuses[t.marks[s.id]]+'</div>').join('')||'No attendance recorded.')
 document.body.append(panel)
 panel.onclose=()=>panel.remove()
 panel.querySelector('#back').onclick=()=>panel.close()
 panel.querySelector('#modify').onclick=()=>{panel.close();editMember(s)}
 let pic=panel.querySelector('img'),note=panel.querySelector('#photoNote')
 if(pic){
  if(photo(s).startsWith('https://drive.google.com/')){
   let link=document.createElement('a')
   link.href='https://drive.google.com/open?id='+new URL(photo(s)).searchParams.get('id')
   link.target='_blank';link.rel='noreferrer';link.textContent='Open original in Drive';link.style.color='#ffda89'
   note.after(link)
  }
  pic.onerror=()=>{pic.hidden=true;note.textContent='Enable Drive photos or refresh your offline copy.'}
  pic.parentElement.style.cursor='zoom-in'
  pic.parentElement.onclick=()=>{let box=pic.parentElement;box.style.width=box.style.height=box.style.width==='144px'?Math.min(panel.clientWidth-50,410)+'px':'144px';pic.style.objectFit=box.style.width==='144px'?'cover':'contain'}
 }else note.textContent='No usable photo in this record'
 outsideClose(panel);panel.showModal();observePics(panel)
}

const orderKey='crpg-order',alphabet=new Intl.Collator('fil',{sensitivity:'base',numeric:true})
let first=localStorage.getItem(orderKey)?.startsWith('first')||false
let descending=localStorage.getItem(orderKey)?.endsWith('desc')||false
function orderLabel(s){
 return first?esc([s.firstName,s.middleName,s.lastName].filter(Boolean).join(' ')):name(s)
}
function sortedRoster(list){
 const keys=first?['firstName','lastName','middleName','number']:['lastName','firstName','middleName','number']
 return [...list].sort((a,b)=>{
  for(let k of keys){
   let diff=alphabet.compare((a[k]||'').trim(),(b[k]||'').trim())
   if(diff)return descending?-diff:diff
  }
  return 0
 })
}
function sortBy(given,reverse){
 first=given;descending=reverse
 localStorage.setItem(orderKey,(first?'first':'last')+(descending?'desc':'asc'));render()
}
function outsideClose(panel){
 const outside=e=>{
  const r=panel.getBoundingClientRect()
  return e.target===panel&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)
 }
 let started=false
 panel.addEventListener('pointerdown',e=>{started=outside(e)})
 panel.addEventListener('click',e=>{if(started&&outside(e)){e.preventDefault();panel.close()}started=false})
}
const rounds=new Map()
function eligible(c,date,unmarked){
 const marks=c.sessions.find(t=>t.date===date)?.marks||{}
 return c.students.filter(s=>!s.dropped&&(['PRESENT','LATE'].includes(marks[s.id])||(unmarked&&(!marks[s.id]||marks[s.id]==='UNCHECKED'))))
}
function drawOne(pool,seen){
 const left=pool.filter(s=>!seen.has(s.id))
 if(!left.length)return null
 const selected=left[Math.floor(Math.random()*left.length)]
 seen.add(selected.id);return selected
}
function recite(c){
 const key=JSON.stringify([c.id,day])
 if(!rounds.has(key))rounds.set(key,{seen:new Set(),extra:false,last:null})
 const round=rounds.get(key),panel=document.createElement('dialog')
 panel.setAttribute('aria-label','Recitation')
 panel.style.textAlign='center'
 panel.innerHTML='<nav style="margin-top:0"><h3 class=grow>Recitation</h3><button data-close>Close</button></nav><small>'+esc(c.section)+' · '+esc(day)+'</small><label style="display:flex;align-items:center;justify-content:center;gap:8px"><input type=checkbox style="width:22px;height:22px;min-height:0;margin:0">Include unmarked students</label><div aria-live="polite"></div><nav style="margin-bottom:0"><button data-reset>Reset round</button><button data-next class="gold grow">Draw</button></nav>'
 const get=x=>panel.querySelector(x),output=get('[aria-live]'),next=get('[data-next]'),toggle=get('input')
 toggle.checked=round.extra
 function refresh(){
  let pool=eligible(c,day,round.extra),last=pool.find(s=>s.id===round.last)
  let left=pool.filter(s=>!round.seen.has(s.id)).length
  output.innerHTML=(last?portrait(last,true)+'<h2 style="font-size:32px">'+orderLabel(last)+'</h2><small>'+esc(last.number)+'</small>':'')+'<p>'+(pool.length?(left?left+' of '+pool.length+' remaining':'Round complete · '+pool.length+' called'):round.extra?'No eligible students.':'Mark students present or late, or include unmarked students.')+'</p>'
  observePics(output)
  next.disabled=!left;next.textContent=!left?'No draws left':last?'Draw next':'Draw'
  get('[data-reset]').disabled=!round.seen.size
 }
 toggle.onchange=()=>{round.extra=toggle.checked;refresh()}
 next.onclick=()=>{round.last=drawOne(eligible(c,day,round.extra),round.seen)?.id;refresh()}
 get('[data-reset]').onclick=()=>{round.seen.clear();round.last=null;refresh()}
 get('[data-close]').onclick=()=>panel.close()
 panel.onclose=()=>panel.remove();outsideClose(panel);document.body.append(panel);panel.showModal();refresh()
}

function draw(){
 let c=book.classes[idx],actions=[]
 function btn(label,fn,cls=''){return '<button class="'+cls+'" data-i="'+(actions.push(fn)-1)+'">'+label+'</button>'}
 main.onclick=e=>{let b=e.target.closest('button[data-i]');if(b)actions[b.dataset.i]()}
 function go(i,t=0){idx=i;tab=t;render()}
 const create=()=>edit('New party',party,{},v=>{book.classes.push({...v,id:id(),students:[],sessions:[],factions:[],archived:false,removedStudents:[],emblem:'franuka_0'+(book.classes.length%8+1)});archive=false;idx=book.classes.length-1;tab=1;save()})
 if(!c){
 let cards=book.classes.map((p,i)=>!!p.archived!==archive?'':btn('<img alt="" src="'+(/^franuka_0[1-8]$/.test(p.emblem)?p.emblem:'franuka_01')+'.png"><h3>'+esc(p.section)+'</h3><p>'+esc(p.courseName||p.courseCode)+'</p><small>'+p.students.filter(s=>!s.dropped).length+' members · '+p.sessions.length+' sessions</small>',()=>go(i),'card')).join('')
 main.innerHTML='<h2>Party hall</h2><nav>'+['Active','Archived'].map((l,i)=>btn(l,()=>{archive=!!i;render()},archive===!!i?'on':'')).join('')+'<span class=grow></span>'+btn('+ New party',create,'gold')+'</nav><div class=grid>'+(cards||'<div class="card hero"><img src=franuka_03.png alt=""><img src=franuka_08.png alt=""><img src=franuka_04.png alt=""><h3>'+(archive?'No archived parties':'Gather your party')+'</h3><p>'+(archive?'Archived classes will appear here.':'Create a class or bring your Android records over.')+'</p>'+(archive?'':btn('Restore Android backup',()=>$('#file').click()))+'</div>')+'</div>';return}
 let active=c.students.filter(s=>!s.dropped)
 let html='<nav>'+btn('‹ Party hall',()=>go(-1))+'<span class=grow></span>'+btn('Edit party',()=>edit('Party details',party,c,v=>{Object.assign(c,v);save()}))+btn(c.archived?'Reactivate':'Archive',()=>{c.archived=!c.archived;archive=c.archived;idx=-1;save()})+'</nav><h2>'+esc(c.section)+'</h2>'+esc(party.slice(1).map(([k])=>c[k]).filter(Boolean).join(' · '))+'<nav>'+['Attendance','Members','Factions'].map((l,i)=>btn(l,()=>go(idx,i),tab===i?'on':'')).join('')+'</nav>'
 function student(s){edit(s?'Member profile':'New member',profile,s||{},v=>{
 if(c.students.some(x=>x!==s&&(x.number.toLowerCase()===v.number.toLowerCase()||v.email&&x.email?.toLowerCase()===v.email.toLowerCase()))){alert('Student number or email already in use.');return false}
 if(s)Object.assign(s,v);else c.students.push({...v,id:id(),dropped:false});save()})}
 if(tab===1)html+=btn('+ Add member',()=>student(),'gold')+' <small>'+active.length+' active</small>'
 let session=c.sessions.find(t=>t.date===day)
 function mark(list){if(!session){session={date:day,id:id(),marks:{}};c.sessions.push(session)}
 for(let s of list)session.marks[s.id]=list===active?'PRESENT':({PRESENT:'UNEXCUSED',UNEXCUSED:'UNCHECKED'}[session.marks[s.id]]||'PRESENT');save()}
 if(tab===0){
 let count=v=>active.filter(s=>session?.marks[s.id]===v).length
 html+='<nav><input aria-label="Attendance date" type=date value="'+day+'"><select aria-label="Past sessions"><option value="">History</option>'+c.sessions.map(t=>t.date).sort().reverse().map(d=>'<option>'+d+'</option>').join('')+'</select>'+(active.length?btn('All present',()=>{if(!session||confirm('Mark every active member present for '+day+'?'))mark(active)}):'')+'</nav><p>'+count('PRESENT')+' present · '+count('UNEXCUSED')+' absent · '+active.length+' active</p>'+(active.length?'':btn('Add members',()=>go(idx,1)))}
 if(tab<2)html+='<nav aria-label="Roster order">'+btn('First name',()=>sortBy(true,descending),first?'on':'')+btn('Last name',()=>sortBy(false,descending),first?'':'on')+btn(descending?'Z → A':'A → Z',()=>sortBy(first,!descending))+'<span class=grow></span>'+btn('Recitation',()=>recite(c),'gold')+'</nav>'
 if(tab<2)for(let s of sortedRoster(tab?c.students:active)){
 let n=c.sessions.filter(t=>t.marks[s.id]==='UNEXCUSED').length,v=session?.marks[s.id]||'UNCHECKED'
 html+='<div class=row>'+btn(portrait(s)+orderLabel(s)+'<br><small>'+esc(s.number)+' · <span class="'+(n>=6?'red':n>=3?'yellow':'')+'">'+n+' absences</span></small>',()=>inspectMember(c,s,student),'name grow')+(tab?btn(s.dropped?'Restore':'Drop',()=>{if(confirm((s.dropped?'Restore':'Drop')+' this member and retain history?')){s.dropped=!s.dropped;save()}}):btn(statuses[v],()=>mark([s]),v))+'</div>'}
 if(tab===2){
 html+=active.length?btn('+ Random factions',()=>edit('Random factions',[['purpose','Activity',1]],{},v=>{
 let size=Number(v.size),groups=Array.from({length:size},(_,i)=>({id:id(),name:'Group '+(i+1),studentIds:[]})),pool=[...active]
 for(let i=0;pool.length;i++)groups[i%size].studentIds.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0].id)
 c.factions.push({id:id(),purpose:v.purpose,size,groups,sizing:'GROUP_COUNT',assignment:'RANDOM'});save()},'<label>Number of groups<input name=size type=number min=1 max='+active.length+' required></label>'),'gold'):'Add active members to form factions.'
 for(let f of [...c.factions].reverse())html+='<h2>'+esc(f.purpose)+'</h2><div class=grid>'+f.groups.map(g=>'<div class=card><h3>'+esc(g.name)+'</h3>'+g.studentIds.map(k=>'<p>'+name(c.students.find(s=>s.id===k))+'</p>').join('')+'</div>').join('')+'</div>'}
 main.innerHTML=html
 if(!tab)main.querySelectorAll('input,select').forEach(el=>el.onchange=()=>{if(el.value){day=el.value;render()}})
}
$('#backup').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(book,null,2)],{type:'application/json'}));a.download='ClassRecord-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
$('#restore').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value=''
 try{let b=validate(JSON.parse(await f.text()));if(confirm('Replace all web records with '+b.classes.length+' parties and '+b.classes.reduce((n,c)=>n+c.students.length,0)+' members? Save a backup first if needed.')){idx=-1;archive=false;save(b)}}catch{alert('Invalid backup. Your records are unchanged.')}}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('#state').textContent='App ready · 2.2').catch(()=>$('#state').textContent='Offline unavailable')
