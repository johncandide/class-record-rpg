const clientID='452980394145-de7r97l9s6r6b9a5c5kton0ifqcqfiuj.apps.googleusercontent.com'
const scope='https://www.googleapis.com/auth/drive.', api='https://www.googleapis.com/drive/v3/'
const pinsKey='crpg-pins-v2',accountKey='crpg-owner', eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
let owner=localStorage.getItem(accountKey),pinRaw=localStorage.getItem(pinsKey)
let pins=new Map(JSON.parse(pinRaw||'[]')),heads=new Map(),dirty=new Map(),saved=new Map()
let token='',photos=false,busy=false,connected=false,mode=owner?'offline':'legacy',message='',expiry=0
const bar=document.createElement('div')
main.before(bar)
const say=t=>{message=t;controls()}
function controls(){
 let c=book.classes[idx],live=mode==='drive',old=mode==='legacy'
 const action=(label,fn,gold=false)=>{
  let button=document.createElement('button')
  button.textContent=label;button.disabled=busy
  if(gold)button.className='gold'
  button.onclick=fn;nav.append(button)
 }
 bar.innerHTML='<nav style="margin:14px 0 6px"></nav><small role="status"></small>'
 let nav=bar.firstChild
 if(!connected)action('Connect Google Drive',()=>authorize(photos),true)
 else{
  action('Sync now',sync,true)
  if(!c||!c.archived)action('Sync roster from Google Sheets',reviewRoster)
  if(!photos)action('Enable Drive photos',()=>authorize(true))
  if(c)action(pins.has(c.id)?'Remove offline copy':'Available offline',()=>togglePin(c))
  if(c&&pins.has(c.id)&&photos)action('Refresh photos',()=>downloadPhotos(c))
  if(raw&&live)action('Review old local copy',review)
  action('Disconnect',disconnect)
 }
 bar.lastChild.textContent=(old?'Original device records':live?'Google Drive':'Offline classes')+' · '+(dirty.size?dirty.size+' pending · ':'')+message
 $('#restore').hidden=!old&&!(live&&!book.classes.length)
 $('footer small').textContent=old?'Connect Drive to start syncing. Your existing records stay intact.':live?'Backups export a separate JSON file. Only selected classes are saved offline.':'Backup exports only classes on this device.'
 main.inert=busy;$('#restore').disabled=busy;$('#backup').disabled=busy
}
function storePins(){
 if(localStorage.getItem(pinsKey)!==pinRaw)throw Error('Offline records changed in another tab. Export before reopening.')
 let value=JSON.stringify([...pins]);localStorage.setItem(pinsKey,value);pinRaw=value
}
function offline(){
 book={format:'ClassRecordRPG',version:1,classes:[...pins.values()].map(x=>structuredClone(x.c))}
 for(let [k,x] of pins){heads.set(k,x.base);if(x.pending)dirty.set(k,x.pending)}
 idx=-1;mode='offline';render()
}
function loadLogin(){
 if(!navigator.onLine||window.google?.accounts||$('#gis'))return
 let tag=document.createElement('script');tag.id='gis';tag.src='https://accounts.google.com/gsi/client'
 tag.onerror=()=>tag.remove();document.head.append(tag)
}
function authorize(wantPhotos){
 if(!window.google?.accounts){loadLogin();say('Google sign-in is loading. Check your connection and tap again.');return}
 if(wantPhotos&&!confirm('Google requires read access to all Drive files to load existing private photos. Class Record RPG requests only images linked in your rosters. Continue?'))return
 google.accounts.oauth2.initTokenClient({client_id:clientID,scope:'openid email '+scope+'appdata'+(wantPhotos? ' '+scope+'readonly':''),include_granted_scopes:true,
 error_callback:()=>say('Google sign-in closed. Tap Connect to retry.'),
 callback:async r=>{
 if(r.error||!r.access_token){say('Sign-in declined. No records moved.');return}
 try{
 const resp=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+r.access_token},cache:'no-store'})
 if(!resp.ok)throw Error('Cannot verify Google account.')
 const user=await resp.json()
 if(!user.email_verified||!user.sub||owner&&user.sub!==owner)throw Error('Use the same Google account as the original sync.')
 if(!owner&&!confirm('Connect to '+user.email+'? Class records will sync to private Google Drive app storage.'))return
 clearPictures();token=r.access_token;expiry=Date.now()+Number(r.expires_in)*1000
 photos=r.scope.split(' ').includes(scope+'readonly')
 owner=user.sub
 await sync()
 }catch(e){say(e.message)}
 }}).requestAccessToken()
}
async function request(path,opts={}){
 if(!token||Date.now()>=expiry){connected=false;controls();throw Error('Reconnect Google Drive to continue.')}
 const response=await fetch(path.startsWith('https:')?path:api+path,{...opts,cache:'no-store',headers:{...opts.headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(45000)})
 if(response.status===401){forgetGrant();connected=false;token=''}
 if(!response.ok)throw Error('Drive '+response.status+(response.status===401?' · Reconnect to continue.':' · Check permissions and retry.'))
 return response
}
// Immutable revisions. Two concurrent writes remain separate heads until reconciled.
async function listHeads(){
 let page='',rows=[]
 do{
 const q=new URLSearchParams({spaces:'appDataFolder',q:"trashed=false and name='crpg2.json'",fields:'nextPageToken,files(id,appProperties)',pageSize:'1000',pageToken:page})
 const r=await (await request('files?'+q)).json()
 rows.push(...r.files.map(f=>({...f.appProperties,file:f.id})));page=r.nextPageToken
 }while(page)
 let parents=new Set(rows.flatMap(x=>[x.prev,x.other]).filter(Boolean)),map=new Map()
 for(let row of rows)if(!parents.has(row.rev)){
  if(!map.has(row.party))map.set(row.party,new Map())
  map.get(row.party).set(row.rev,row)
 }
 return map
}
async function upload(c,rev,prev,other){
 const boundary=id(),properties={party:c.id,rev}
 if(prev)properties.prev=prev
 if(other)properties.other=other
 const meta={name:'crpg2.json',parents:['appDataFolder'],appProperties:properties}
 let body=[meta,c].map(x=>'--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(x)+'\r\n').join('')+'--'+boundary+'--'
 const file=await (await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body})).json()
 check(file.id)
 return {...properties,file:file.id}
}
async function read(row){
 let c=await (await request('files/'+encodeURIComponent(row.file)+'?alt=media')).json()
 check(c.id===row.party);validate({format:'ClassRecordRPG',version:1,classes:[c]});return c
}
function conflict(c){
 let copy=structuredClone(c);copy.id=id();copy.section+=' (conflict copy)';return copy
}
function queue(c){
 if(!dirty.has(c.id))dirty.set(c.id,id())
 if(pins.has(c.id)){
  pins.set(c.id,{c:structuredClone(c),base:heads.get(c.id),pending:dirty.get(c.id)})
  storePins()
 }
}
let timer
function change(next){
 try{
 validate(next);book=next
 for(let c of book.classes)if(!eq(c,saved.get(c.id))){
  dirty.set(c.id,id());queue(c);saved.set(c.id,structuredClone(c))
 }
 render();say([...dirty.keys()].some(k=>!pins.has(k))?'Keep open until saved to Drive.':'Saved offline · waiting for sync')
 clearTimeout(timer);if(connected&&navigator.onLine)timer=setTimeout(sync,850)
 return true
 }catch(e){say('Save failed · '+e.message);alert('Keep this window open and export a backup. '+e.message);return false}
}
async function sync(){
 if(busy)return
 if(document.querySelector('dialog[open]')){if(dirty.size){clearTimeout(timer);timer=setTimeout(sync,3000)}return}
 if(!navigator.onLine){say('Offline · reconnect to sync');return}
 busy=true;clearTimeout(timer);say('Checking Drive…')
 let current=book.classes[idx]?.id,merged=new Map(),warnings=0
 try{
 let remote=await listHeads(),local=new Map(book.classes.map(c=>[c.id,c]))
 if(mode==='drive'&&[...heads.keys()].some(k=>!remote.has(k)&&local.has(k)))throw Error('Drive listing incomplete. Retry sync.')
 if(mode==='legacy'&&local.size&&!remote.size&&!confirm('Copy '+local.size+' classes from this device to your private Drive storage? The original stays here for review.'))return
 if(mode==='legacy'&&remote.size&&local.size&&!dirty.size&&!confirm('Open existing Drive classes? Your previous device records will stay separate for review.'))return
 if(mode==='legacy'&&(!remote.size||dirty.size))for(let c of local.values())if(!heads.has(c.id))queue(c)

 if(mode==='legacy'&&remote.size&&!dirty.size)local.clear()
 for(let [k,variants] of remote){
 let rows=[...variants.values()].sort((a,b)=>a.rev.localeCompare(b.rev))
 let row=rows.shift()
 let c=mode==='drive'&&heads.get(k)===row.rev&&!dirty.has(k)&&local.has(k)?local.get(k):await read(row)
 for(let branch of rows){
  const alt=await read(branch)
  if(!eq(c,alt)){
   let copy=conflict(alt);await upload(copy,id());merged.set(copy.id,copy);warnings++
  }
  row=await upload(c,id(),row.rev,branch.rev)
 }
 if(dirty.has(k)&&heads.get(k)!==row.rev){
  if(!eq(c,local.get(k))){
   let copy=conflict(local.get(k));let created=await upload(copy,id());heads.set(copy.id,created.rev);merged.set(copy.id,copy);warnings++
  }
  dirty.delete(k)
 }
 if(!dirty.has(k)){heads.set(k,row.rev);merged.set(k,c)}
 }
 for(let [k,rev] of [...dirty]){
 let c=local.get(k);check(c)
 if(heads.get(k)&&!remote.has(k))throw Error('Missing Drive revision. Export a backup before retrying.')
 say('Saving '+c.section+'…')
 const uploaded=await upload(c,rev,heads.get(k));if(mode==='legacy')check(eq(c,await read(uploaded)));heads.set(k,rev);merged.set(k,c);dirty.delete(k)
 if(pins.has(k)){pins.set(k,{base:rev,c:structuredClone(c)});storePins()}
 }
 for(let [k,x] of pins){
 if(!merged.has(k))throw Error('An offline class is missing from Drive. Your device copy was retained.')
 pins.set(k,{base:heads.get(k),c:structuredClone(merged.get(k))})
 }
 if(pins.size)storePins()
 book=validate({format:'ClassRecordRPG',version:1,classes:[...merged.values()].sort((a,b)=>a.section.localeCompare(b.section))})
 saved=new Map(book.classes.map(c=>[c.id,structuredClone(c)]))
 localStorage.setItem(accountKey,owner);mode='drive';connected=true;rememberGrant();idx=book.classes.findIndex(c=>c.id===current)
 render();say(warnings?'Both versions saved. Review conflict copies.':'Synced · '+new Date().toLocaleTimeString())
 if(warnings)alert('Different versions were preserved as separate classes. Review the conflict copies before taking attendance.')
 return !warnings
 }catch(e){say('Sync incomplete · '+e.message+' Keep open and retry.')}
 finally{busy=false;controls()}
}
function review(){
 if(!raw||dirty.size||!connected)return
 const original=validate(JSON.parse(raw)),lookup=new Map(book.classes.map(c=>[c.id,c]))
 let differences=original.classes.filter(c=>!eq(c,lookup.get(c.id)))
 if(differences.length){
 if(confirm('Keep both versions by importing '+differences.length+' different local classes as separate copies into Drive?')){
 for(let c of differences)book.classes.push(lookup.has(c.id)?conflict(c):c)
 change(book)
 }
 return
 }
 if(localStorage.getItem(key)===raw&&confirm('All original classes match the synced Drive data. Remove the old local records from this device? Offline selections stay available.')){
 localStorage.removeItem(key);raw=null;controls()
 }
}
function disconnect(){
 if(dirty.size){say('Sync pending edits before disconnecting.');return}
 forgetGrant();connected=false;token=""
 location.reload()
}
const photoCache=k=>'crpg-photos-'+encodeURIComponent(k)
const imageKey=f=>new URL('./private-portrait/'+encodeURIComponent(f),location.href).href
const fileFor=s=>{let src=photo(s);return src.startsWith('https://drive.google.com/')?new URL(src).searchParams.get('id'):null}
let urls=new Map(),jobs=[],activeJobs=0
function clearPictures(){
 for(let item of urls.values())item.then(v=>URL.revokeObjectURL(v)).catch(()=>{})
 urls.clear()
}
function pump(){
 while(activeJobs<4&&jobs.length){
  activeJobs++;jobs.shift()().finally(()=>{activeJobs--;pump()})
 }
}
async function picture(f,k,refresh=false){
 if(pins.has(k)&&!refresh){
 const hit=await (await caches.open(photoCache(k))).match(imageKey(f))
 if(hit)return hit.blob()
 }
 if(!photos||!navigator.onLine)throw Error('Enable Drive photos while online.')
 const blob=await (await request('files/'+encodeURIComponent(f)+'?alt=media')).blob()
 if(!/^image\/(jpeg|png|gif|webp|bmp|avif|heic|heif)$/i.test(blob.type))throw Error('Unsupported image.')
 let img=new Image(),url=URL.createObjectURL(blob)
 try{
 img.src=url;await img.decode()
 let canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(img.width,img.height))
 canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
 let small=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.86));check(small)
 if(pins.has(k)&&refresh)await (await caches.open(photoCache(k))).put(imageKey(f),new Response(small))
 return small
 }finally{URL.revokeObjectURL(url)}
}
function fetchPic(f,k){
 const tag=k+'/'+f
 if(!urls.has(tag))urls.set(tag,new Promise((resolve,reject)=>{
 jobs.push(async()=>{try{resolve(URL.createObjectURL(await picture(f,k)))}catch(e){urls.delete(tag);reject(e)}});pump()
 }))
 return urls.get(tag)
}
let observer=new IntersectionObserver(entries=>{
 for(let {target,isIntersecting} of entries)if(isIntersecting){
 observer.unobserve(target)
 let k=book.classes[idx]?.id
 fetchPic(target.dataset.pic,k).then(url=>{target.src=url;target.hidden=false}).catch(()=>{target.hidden=true;target.onerror?.()})
 }
},{rootMargin:'100px'})
function observePics(parent){
 for(let img of parent.querySelectorAll('img[data-pic]'))observer.observe(img)
}
async function downloadPhotos(c){
 busy=true;let files=[...new Set(c.students.map(fileFor).filter(Boolean))],done=0,failed=0
 async function worker(){
 while(files.length){
 let f=files.pop()
 try{await picture(f,c.id,true)}catch{failed++}
 say('Offline photos · '+(++done)+' checked · '+failed+' unavailable')
 }
 }
 try{await Promise.all([worker(),worker(),worker()]);clearPictures();render();say('Class saved offline · '+(done-failed)+' photos saved · '+failed+' unavailable')}
 finally{busy=false;controls()}
}
async function togglePin(c){
 try{
 if(dirty.size){say('Sync changes before changing offline access.');return}
 if(pins.has(c.id)){
 if(!confirm('Remove this device’s class copy and offline photos? The Drive records stay intact.'))return
 pins.delete(c.id);storePins();await caches.delete(photoCache(c.id));say('Offline copy removed. Drive records retained.')
 }else{
 pins.set(c.id,{base:heads.get(c.id),c:structuredClone(c)});storePins()
 if(photos)await downloadPhotos(c)
 else say('Class saved offline. Enable Drive photos, then refresh photos to include them.')
 }
 }catch(e){pins=new Map(JSON.parse(pinRaw||'[]'));say('Offline storage error · '+e.message)}
}
function render(){
 if(idx<0)clearPictures()
 observer.disconnect();draw();observePics(main);controls()
 if(mode==='drive'&&!navigator.onLine&&idx>=0&&!pins.has(book.classes[idx].id)){
 main.innerHTML='<h2>Online class</h2><p>Reconnect to work with this class. Select Available offline while online to keep a copy.</p><button>Party hall</button>'
 main.querySelector('button').onclick=()=>{idx=-1;render()};return
 }
 if(mode==='offline'){
 for(let button of main.querySelectorAll('button'))if(button.textContent.includes('New party')||button.textContent.includes('Restore Android'))button.hidden=true
 if(!book.classes.length)main.innerHTML='<h2>Party hall</h2><p>Connect Google Drive to open classes. Choose Available offline inside a class to keep a copy here.</p>'
 }
}
addEventListener('beforeunload',e=>{if([...dirty.keys()].some(k=>!pins.has(k))){e.preventDefault();e.returnValue=''}})
addEventListener('online',()=>{loadLogin();if(token)sync();else say('Connect Google Drive to sync.')})
addEventListener('offline',()=>{if(!busy&&!document.querySelector('dialog[open]'))render();say('Offline · only selected classes persist after closing.')})
addEventListener('storage',e=>{if(e.key===pinsKey||e.key===accountKey){if(!dirty.size)location.reload();else say('Another window changed records. Export before closing.')}})
addEventListener('focus',()=>{if(connected&&!busy&&navigator.onLine&&!dirty.size&&!document.querySelector('dialog[open]'))sync()})
loadLogin()
if(owner){offline();saved=new Map(book.classes.map(c=>[c.id,structuredClone(c)]))}
else render()

setInterval(()=>{
 if(!connected||busy||document.hidden||!navigator.onLine||document.querySelector('dialog[open]'))return
 if(Date.now()>=expiry){connected=false;say('Reconnect Google Drive.');return}
 if(dirty.size||idx<0)sync()
},90000)
const sessionKey='crpg-resume'
function forgetGrant(){
 try{
 const slot=sessionStorage.getItem(sessionKey)
 sessionStorage.removeItem(sessionKey)
 navigator.serviceWorker?.controller?.postMessage({op:'forget',slot})
 }catch{}
}
function rememberGrant(){
 try{
 const worker=navigator.serviceWorker?.controller
 if(!worker||!owner||!connected||!token)return
 const slot=sessionStorage.getItem(sessionKey)||id()
 sessionStorage.setItem(sessionKey,slot)
 worker.postMessage({op:'remember',slot,grant:{owner,token,expiry,photos}})
 }catch{}
}
function restoreGrant(){
 try{
 const slot=sessionStorage.getItem(sessionKey),worker=navigator.serviceWorker?.controller
 if(!owner||!slot||!worker||performance.getEntriesByType('navigation')[0]?.type!=='reload')return
 const channel=new MessageChannel()
 channel.port1.onmessage=async({data})=>{
 channel.port1.close()
 if(!data||data.owner!==owner||data.expiry<=Date.now()+15000||token||busy)return
 token=data.token;expiry=data.expiry;photos=data.photos
 if(navigator.onLine)await sync()
 }
 worker.postMessage({op:'resume',slot},[channel.port2])
 setTimeout(()=>channel.port1.close(),2500)
 }catch{}
}
addEventListener('pagehide',rememberGrant)
restoreGrant()

// Resolve the existing private response sheet without publishing its URL.
async function sourceRows(){
 const q=new URLSearchParams({q:"trashed=false and mimeType='application/vnd.google-apps.spreadsheet' and name contains 'Student'",fields:'nextPageToken,files(id)',pageSize:'1000',spaces:'drive'})
 do{
  let result=await (await request('files?'+q)).json()
  for(let {id} of result.files){
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))
   if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!=='cc945ffbdc6d1b3b54fe502d36ba6437fd6bde9763b7a4f92ae27335996108bd')continue
   let csv=await (await request('files/'+encodeURIComponent(id)+'/export?mimeType=text%2Fcsv')).text()
   return rosterCSV(csv)
  }
  if(!result.nextPageToken)break
  q.set('pageToken',result.nextPageToken)
 }while(true)
 throw Error('Student profile sheet unavailable. Check Drive access and the sheet name.')
}
function rosterCSV(csv){
 let rows=[],row=[],field='',quoted=false
 for(let i=0;i<csv.length;i++){
  const ch=csv[i]
  if(ch==='"'){
   if(quoted&&csv[i+1]==='"'){field+='"';i++}
   else quoted=!quoted
  }else if(!quoted&&(ch===','||ch==='\n'||ch==='\r')){
   row.push(field.trim());field=''
   if(ch!==','){if(row.some(Boolean))rows.push(row);row=[]}
  }else field+=ch
 }
 if(quoted)throw Error('Incomplete sheet export.')
 if(row.length||field){row.push(field.trim());rows.push(row)}
 const headers=rows.shift()||[]
 const keys=['','email','photoLink','firstName','middleName','lastName','number','city','province','contact','program','section','school','year']
 const labels=['Timestamp','Email','Upload your 2x2 photo','First Name','Middle Name','Last Name','Student Number','City or Municipality','Province','Contact Number','Degree Program','Section','Full Name of Cooperating School','School Year']
 const columns=labels.map(l=>headers.indexOf(l))
 if(!rows.length||columns.includes(-1))throw Error('Check the response sheet headers. No changes made.')
 return rows.map(r=>Object.fromEntries(keys.slice(1).map((k,i)=>[k,r[columns[i+1]]||''])))
}
const tidy=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ')
const numKey=v=>tidy(v).replace(/[\s-]/g,'')
const yearKey=v=>tidy(v).replace(/^(\d{4})\s*[-–/]\s*(?:20)?(\d\d)$/,'$1-$2')
const samePerson=(a,b)=>tidy(a.firstName)===tidy(b.firstName)&&tidy(a.lastName)===tidy(b.lastName)
function rosterPlan(c,rows){
 let add=[],review=[],duplicates=0
 let programs=new Set(c.students.map(s=>tidy(s.program)).filter(Boolean))
 let group=rows.filter(s=>tidy(s.section)===tidy(c.section)&&(!s.year||!c.year||yearKey(s.year)===yearKey(c.year)))
 let known=[...c.students,...(c.removedStudents||[])]
 for(let s of group){
  const number=numKey(s.number),mail=tidy(s.email)
  if(!number||!s.firstName||!s.lastName){review.push(s);continue}
  if(known.some(x=>numKey(x.number)===number))continue
  if((programs.size&&!programs.has(tidy(s.program)))||known.some(x=>samePerson(s,x)||mail&&tidy(x.email)===mail)||
    group.some(x=>x!==s&&(numKey(x.number)===number?(!samePerson(x,s)||tidy(x.email)!==mail):samePerson(x,s)||mail&&tidy(x.email)===mail))){
   review.push(s);continue
  }
  if(add.some(x=>numKey(x.number)===number)){duplicates++;continue}
  add.push(s)
 }
 return {add,review,duplicates,count:group.length}
}
function appendRoster(original,choices){
 const updated=structuredClone(original)
 for(let [cid,student] of choices){
  const c=updated.classes.find(x=>x.id===cid)
  check(c&&!c.archived&&rosterPlan(c,[student]).add.length===1)
  const {section,year,...data}=student
  c.students.push({...data,id:id(),dropped:false,notes:''})
 }
 for(let [i,c] of updated.classes.entries()){
  let old=original.classes[i]
  check(eq({...c,students:c.students.slice(0,old.students.length)},old))
 }
 return validate(updated)
}
async function reviewRoster(){
 if(!photos){alert('Enable Drive photos first. The same read permission allows access to the private roster sheet.');return}
 if(!navigator.onLine||dirty.size){say('Connect and finish syncing before reviewing rosters.');return}
 let selected=book.classes[idx]?.id
 if(!await sync())return
 busy=true;say('Checking Google Sheets…')
 try{
 const rows=await sourceRows()
 const classes=book.classes.filter(c=>!c.archived&&!c.section.includes('(conflict copy)')&&(!selected||c.id===selected))
 if(!classes.length)throw Error('Open an active class or return to Party hall.')
 const panel=document.createElement('dialog'),choices=[]
 panel.style.width='min(96%,680px)'
 panel.innerHTML='<h3>Sync roster from Google Sheets</h3><p>Choose additions by course. Confirm the school year for undated responses. Existing students, past attendance and groups stay unchanged.</p><div data-list></div><nav style="position:sticky;bottom:0;background:#342b46;padding:8px"><button data-cancel>Cancel</button><button class="gold grow" data-apply disabled>Add selected</button></nav>'
 const apply=panel.querySelector('[data-apply]')
 function picked(){return choices.filter(x=>x.box.checked).map(x=>[x.cid,x.s])}
 function count(){let n=picked().length;apply.disabled=!n;apply.textContent='Add selected ('+n+')'}
 for(let c of classes){
  const plan=rosterPlan(c,rows),box=document.createElement('div')
  box.style.cssText='border-top:1px solid #78638c;padding:14px 0'
  box.innerHTML='<h3>'+esc(c.section)+' · '+esc(c.courseName||c.courseCode||'Untitled')+'</h3><small>'+esc([c.year,c.semester].filter(Boolean).join(' · ')||'Year unspecified')+' · '+c.students.filter(s=>!s.dropped).length+' active · '+(plan.count?plan.add.length+' additions':'No matching rows')+'</small>'
  for(let s of plan.add){
   const label=document.createElement('label')
   label.style.cssText='display:flex;align-items:center;gap:12px;min-height:44px'
   label.innerHTML='<input type="checkbox" style="width:22px;height:22px;min-height:0;margin:0"><span>'+name(s)+'<br><small>'+esc(s.number)+' · '+esc(s.year||'Undated')+'</small></span>'
   let input=label.querySelector('input');input.onchange=count
   choices.push({box:input,cid:c.id,s});box.append(label)
  }
  if(plan.review.length){
   const note=document.createElement('p')
   note.textContent='Skipped for manual review (identity or program mismatch) — '+plan.review.map(s=>s.firstName+' '+s.lastName).join(', ')
   box.append(note)
  }
  panel.querySelector('[data-list]').append(box)
 }
 panel.querySelector('[data-cancel]').onclick=()=>panel.close()
 apply.onclick=async()=>{
  try{
   const next=appendRoster(book,picked())
   panel.close()
   if(change(next))await sync()
  }catch(e){alert('Roster check failed. '+e.message)}
 }
 panel.onclose=()=>panel.remove();document.body.append(panel);panel.showModal();say('Review additions before saving.')
 }catch(e){say('Roster check stopped · '+e.message)}
 finally{busy=false;controls()}
}
