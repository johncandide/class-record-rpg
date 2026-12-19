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
 try{check(localStorage.getItem(key)===raw);let data=JSON.stringify(validate(next));localStorage.setItem(key,data);raw=data;book=next;render();return true}
 catch(e){alert(e.message+' Check storage and reload if another window changed records.');location.reload();return false}
}
onstorage=e=>{if(e.key===key)location.reload()}
function edit(title,fields,obj,done,extra=''){
 $('section').innerHTML='<h3>'+title+'</h3>'+fields.map(([k,l,r])=>'<label>'+l+'<input name="'+k+'" value="'+esc(obj[k])+'" '+(r?'required pattern=".*\\S.*"':'')+'></label>').join('')+extra
 form.onsubmit=e=>{e.preventDefault();let v=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));if(done(v)!==false)dialog.close()};dialog.showModal()
}
$('#cancel').onclick=()=>dialog.close()
const party=[['section','Section',1],['courseName','Course'],['courseCode','Code'],['semester','Semester'],['year','School year'],['schedule','Schedule'],['room','Room']]
const profile=[['firstName','First name',1],['middleName','Middle name'],['lastName','Last name',1],['number','Student number',1],['email','Email'],['contact','Contact'],['program','Program'],['city','City'],['province','Province'],['school','School'],['notes','Notes']]
const name=s=>esc([s.lastName,[s.firstName,s.middleName].filter(Boolean).join(' ')].join(', '))
function render(){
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
 if(tab<2)for(let s of (tab?c.students:active)){
 let n=c.sessions.filter(t=>t.marks[s.id]==='UNEXCUSED').length,v=session?.marks[s.id]||'UNCHECKED'
 html+='<div class=row>'+btn(name(s)+'<br><small>'+esc(s.number)+' · <span class="'+(n>=6?'red':n>=3?'yellow':'')+'">'+n+' absences</span></small>',()=>student(s),'name grow')+(tab?btn(s.dropped?'Restore':'Drop',()=>{if(confirm((s.dropped?'Restore':'Drop')+' this member and retain history?')){s.dropped=!s.dropped;save()}}):btn(statuses[v],()=>mark([s]),v))+'</div>'}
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
render()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('#state').textContent='Offline ready').catch(()=>$('#state').textContent='Offline unavailable')
