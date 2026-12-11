const $=id=>document.getElementById(id);
const fmt=(v,d=0)=>Number(v).toLocaleString('fa-IR',{maximumFractionDigits:d});
const unit=(v,u,d=0)=>fmt(v,d)+' <span class="unit">'+u+'</span>';
const station=[34.648267,50.872855],shrine=[34.6430,50.8784];
const places=[['ایستگاه راه‌آهن قم',station],['حرم حضرت معصومه (س)',shrine],['مسجد جمکران',[34.5838,50.9147]],['شهر کهک',[34.392,50.864]],['شهر سلفچگان',[34.476,50.458]],['شهر جعفریه',[34.791,50.524]]];
let points=[{name:places[0][0],pos:station},{name:places[1][0],pos:shrine}],tariff=null,route=null,quote=null,issued=null,pending=null,generation=0,border,markers=[],lines=[],working=false;
const faDate=new Intl.DateTimeFormat('fa-IR',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tehran'});
$('today').textContent=faDate.format(new Date());

function message(e){$('msg').textContent=e}
const options={zoomControl:false,attributionControl:true,minZoom:8,maxZoom:18,zoomSnap:.25,maxBoundsViscosity:1,center:[34.643,50.873],zoom:15};
let map;
if(window.qomMapKey){try{map=new L.Map('map',{...options,key:window.qomMapKey,maptype:'dreamy',poi:true,traffic:false})}catch{window.qomMapKey='';window.L=window.qomFallbackLeaflet;const old=$('map');old.replaceWith(old.cloneNode(false))}}
if(!map)map=L.map('map',options);
map.attributionControl.setPrefix(false);
const fill=color=>({fill:true,fillColor:color,fillOpacity:1,stroke:false});
const stroke=(color,weight)=>({color,weight,opacity:1,lineCap:'round',lineJoin:'round'});
const hidden=()=>[];
const vectorTileLayerStyles={};
for(const name of ['boundary','housenumber','place','poi','transportation_name','mountain_peak','water_name','aerodrome_label','aeroway','park'])vectorTileLayerStyles[name]=hidden;
Object.assign(vectorTileLayerStyles,{
 building:()=>fill('#dedcd6'),
 landcover:p=>fill(['wood','grass','farmland'].includes(p.class)?'#c6dcba':'#e5e8d9'),
 landuse:p=>fill(({park:'#c4dbb8',cemetery:'#c8d8c0',residential:'#ebe8e1',railway:'#ddd9d2',hospital:'#ebdadd',school:'#e5e1d8',commercial:'#e6e1d9'})[p.class]||'#e4e3d9'),
 water:()=>fill('#b6d6df'),waterway:p=>stroke('#b5d3dd',p.class==='river'?4:1.5),
 transportation:p=>{if(['rail','transit'].includes(p.class))return {...stroke('#b7b6b0',1),dashArray:'3,3'};const major=['motorway','trunk','primary','secondary','tertiary'].includes(p.class);return major?[stroke('#cfbc99',3.3),stroke('#fff3cd',2.4)]:stroke('#fffefa',p.class==='minor'?1.65:1)}
});
if(!window.qomMapKey)L.vectorGrid.protobuf('./vector-{z}-{x}-{y}.pbf',{rendererFactory:L.canvas.tile,maxNativeZoom:14,maxZoom:18,interactive:false,vectorTileLayerStyles,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://openfreemap.org/">OpenFreeMap</a> · OpenMapTiles'}).addTo(map);
L.control.zoom({position:'topleft',zoomInTitle:'بزرگ‌نمایی',zoomOutTitle:'کوچک‌نمایی'}).addTo(map);
function control(title,html,fn){const c=L.control({position:'topleft'});c.onAdd=()=>{const d=L.DomUtil.create('div','leaflet-bar');d.innerHTML='<button class="fit" title="'+title+'" aria-label="'+title+'">'+html+'</button>';L.DomEvent.disableClickPropagation(d);d.firstChild.onclick=fn;return d};c.addTo(map)}
control('نمایش مسیر',ico('fit'),fit);control('نمایش کل استان',ico('map'),()=>{if(border)map.fitBounds(L.geoJSON(border).getBounds())});
function fit(){const data=route?.geometry?route.geometry.coordinates.map(([x,y])=>[y,x]):points.map(p=>p.pos);map.fitBounds(L.latLngBounds(data),{paddingTopLeft:[45,55],paddingBottomRight:[50,28],maxZoom:16})}
const labels=L.layerGroup().addTo(map);
function labelsDraw(){labels.clearLayers();if(map.getZoom()<13){[['قم',34.64,50.88],['کهک',34.392,50.864],['سلفچگان',34.476,50.458],['جعفریه',34.791,50.524],['قنوات',34.612,51.023],['دستجرد',34.551,50.25]].forEach(([name,y,x])=>L.marker([y,x],{interactive:false,keyboard:false,icon:L.divIcon({className:'maplabel',html:name,iconSize:null})}).addTo(labels));return}const data=[['قم',34.6422,50.884,'city'],['باغ شازده',34.6486,50.8645],['آذر',34.6358,50.887],['خیابان امام خمینی',34.6508,50.881],['رودخانه قمرود',34.6413,50.8716],['میدان شهید مطهری',34.6392,50.875],['سالاریه',34.6202,50.853],['میدان سعیدی',34.6520,50.876]];data.forEach(([s,y,x,c])=>L.marker([y,x],{interactive:false,keyboard:false,icon:L.divIcon({className:'maplabel '+(c||''),html:s,iconSize:null})}).addTo(labels))}
if(!window.qomMapKey){map.on('zoomend',labelsDraw);labelsDraw()}
function inside(pos){if(!border)return false;const rings=border.type==='Polygon'?[border.coordinates]:border.coordinates;return rings.some(poly=>{let yes=false;const ring=poly[0];for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [x,y]=ring[i],[a,b]=ring[j];if((y>pos[0])!==(b>pos[0])&&pos[1]<(a-x)*(pos[0]-y)/(b-y)+x)yes=!yes}return yes})}
function markerLabel(name,index){
 const root=document.createElement('span');
 const pin=document.createElement('span');pin.className='marker '+(index?'red':'green');
 const tag=document.createElement('span');tag.className='mtag';tag.textContent=name;
 root.append(pin,tag);return root.innerHTML;
}
function draw(){markers.forEach(m=>m.remove());lines.forEach(m=>m.remove());lines=[];markers=[];if(route?.geometry){const coords=route.geometry.coordinates.map(([x,y])=>[y,x]);[ ['#ffffff',8],['#476ecc',4.5] ].forEach(([color,weight])=>lines.push(L.polyline(coords,{color,weight,interactive:false}).addTo(map)))}points.forEach((p,i)=>{markers.push(L.marker(p.pos,{interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:markerLabel(p.name,i)})}).addTo(map))})}
let confirmedFare=null;
function metrics(){const meters=route?.distance;
 $('minimumFare').hidden=!(meters!=null&&meters<=1000);
$('km').innerHTML=meters==null?'—':unit(meters/1000,'کیلومتر',3);$('rate').innerHTML=tariff?unit(tariff.rate,'تومان'):'—';$('baseFare').innerHTML=tariff?unit(tariff.baseFare,'تومان'):'—';$('total').innerHTML=meters==null||!tariff?'—':unit(confirmedFare??roundedFare(tariff,meters<=1000?0:meters),'تومان');$('print').disabled=!quote||working;$('status').textContent=issued?'صادر شده':quote?'آماده چاپ':'پیش‌نمایش';$('printLabel').textContent=(issued?'چاپ مجدد بلیت':'صدور و چاپ بلیت')}
function invalidate(){generation++;quote=null;issued=null;route=null;confirmedFare=null;$('paper').hidden=true;message('');draw();metrics()}
let mapField=null;
$('address').oninput=invalidate;
function changedPoint(){
 $('addressBox').hidden=sels[1].value!=='custom';
 invalidate();
}
const sels=[$('origin'),$('dest')];
sels.forEach((el,i)=>{places.forEach(([s],n)=>el.add(new Option(s,n)));el.add(new Option('انتخاب روی نقشه…','map'));el.value=i;el.onchange=()=>{if(el.value==='map'){mapField=i;el.value=el.dataset.last||String(i);map._container.scrollIntoView({behavior:'smooth',block:'center'});message('روی نقطه دلخواه در نقشه کلیک کنید.');return}mapField=null;if(el.value==='custom'||el.value==='search')return;if(i===1)resetDestinationSearch();const [name,pos]=places[+el.value];el.dataset.last=el.value;points[i]={name,pos};changedPoint();fit()}});
$('station').onclick=()=>{sels[0].value='0';sels[0].onchange();message('ایستگاه راه‌آهن قم به‌عنوان مبدأ انتخاب شد.')};
map.on('click',e=>{pending=[e.latlng.lat,e.latlng.lng];if(!inside(pending)){message('نقطه‌ای داخل محدوده استان قم انتخاب کنید.');return}if(mapField!==null){const i=mapField;mapField=null;pick(i);return}$('pick').showModal()});
function pick(i){const el=sels[i];el.querySelector('[value="custom"]')?.remove();const name='نقطه انتخابی '+(i?'مقصد':'مبدأ');el.add(new Option(name,'custom'));el.value=el.dataset.last='custom';points[i]={name,pos:pending};if($('pick').open)$('pick').close();if(i===1){resetDestinationSearch();$('address').value='';}changedPoint();message(i?'مقصد روی نقشه انتخاب شد.':'مبدأ روی نقشه انتخاب شد.')}
$('asOrigin').onclick=()=>pick(0);$('asDest').onclick=()=>pick(1);
const destinationQuery=$('destinationQuery'),destinationResults=$('destinationResults'),destinationStatus=$('destinationStatus');
let selectedSearchName='',destinationIndex,searchRevision=0;
function normalizePlace(text){
 return text.normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[\u200c\u200d-]/g,' ').replace(/[\u064b-\u065f]/g,'').trim().replace(/\s+/g,' ');
}
function closeDestinationResults(){
 destinationResults.hidden=true;destinationQuery.setAttribute('aria-expanded','false');
}
function resetDestinationSearch(){
 searchRevision++;selectedSearchName='';destinationQuery.value='';destinationStatus.hidden=true;closeDestinationResults();
}
function selectDestination([name,lat,lon,detail]){
 const el=sels[1];
 el.querySelector('[value="search"]')?.remove();
 const label=detail==='محدودهٔ زنبیل‌آباد'?('زنبیل‌آباد، '+name):name;
 el.add(new Option(label,'search'));el.value=el.dataset.last='search';
 points[1]={name:label,pos:[lat,lon]};mapField=null;
 destinationQuery.value=selectedSearchName=label;destinationStatus.hidden=true;closeDestinationResults();
 changedPoint();fit();message(label+' به‌عنوان مقصد انتخاب شد.');
}
async function searchDestinations(){
 const rev=++searchRevision,query=normalizePlace(destinationQuery.value);
 destinationResults.replaceChildren();closeDestinationResults();
 destinationStatus.hidden=true;
 if(query.length<2||destinationQuery.value===selectedSearchName)return;
 destinationStatus.textContent='در حال جست‌وجو…';destinationStatus.hidden=false;
 try{
  destinationIndex??=fetch('./destinations.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(rows=>rows.map(row=>({row,name:normalizePlace(row[0]),aliases:normalizePlace(row[4])}))).catch(error=>{destinationIndex=null;throw error});
  const index=await destinationIndex;if(rev!==searchRevision)return;
  const terms=query.split(' '),numeric=term=>/^\d+$/.test(term);
  const matches=index.flatMap(({row,name,aliases})=>{
   const full=name+' '+aliases;
   if(!terms.every(term=>numeric(term)?full.split(' ').includes(term):full.replace(/ /g,'').includes(term)))return [];
   const score=name===query?0:name.startsWith(query)?1:aliases.includes(query)?2:name.includes(query)?3:4;
   return [{row,score}];
  }).sort((a,b)=>a.score-b.score);
  destinationStatus.hidden=matches.length>0;
  destinationStatus.textContent='مقصدی پیدا نشد. نام محله یا خیابان را جست‌وجو کنید یا نقطه را روی نقشه بزنید.';
  for(const {row} of matches.slice(0,20)){
   const li=document.createElement('li'),button=document.createElement('button'),detail=document.createElement('small');
   button.type='button';button.textContent=row[0];detail.textContent=row[3];button.append(detail);li.append(button);destinationResults.append(li);
   button.onclick=()=>selectDestination(row);
  }
  if(matches.length&&document.activeElement===destinationQuery){destinationResults.hidden=false;destinationQuery.setAttribute('aria-expanded','true')}
 }catch{if(rev===searchRevision)destinationStatus.textContent='فهرست مقصدها بارگذاری نشد. دوباره جست‌وجو کنید.'}
}
destinationQuery.oninput=()=>{invalidate();searchDestinations()};
destinationQuery.onfocus=()=>{if(destinationResults.childElementCount&&destinationQuery.value!==selectedSearchName){destinationResults.hidden=false;destinationQuery.setAttribute('aria-expanded','true')}};
destinationQuery.onkeydown=e=>{
 if(e.key==='Escape'){searchRevision++;destinationStatus.hidden=true;closeDestinationResults();return}
 if(!destinationResults.hidden&&(e.key==='ArrowDown'||e.key==='Enter')){e.preventDefault();const first=destinationResults.querySelector('button');if(e.key==='Enter')first?.click();else first?.focus()}
};
destinationResults.onkeydown=e=>{
 if(e.key==='Escape'){destinationQuery.focus();closeDestinationResults();return}
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  e.preventDefault();const sibling=e.key==='ArrowDown'?e.target.parentElement.nextElementSibling:e.target.parentElement.previousElementSibling;
  (sibling?.firstElementChild||destinationQuery).focus();
 }
};
destinationQuery.closest('.destination-search').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))closeDestinationResults()});
$('confirm').onclick=async()=>{if(working)return;
 if(destinationQuery.value.trim()&&destinationQuery.value!==selectedSearchName){message('یک مقصد از پیشنهادهای جست‌وجو انتخاب کنید.');destinationQuery.focus();return}
 const body={points:points.map(p=>({...p}))};
 if(sels[1].value==='custom')body.points[1].name=$('address').value.trim()||('مقصد '+points[1].pos.map(n=>n.toFixed(5)).join('، '));
 const rev=++generation;issued=null;quote=null;confirmedFare=null;$('paper').hidden=true;working=true;metrics();$('confirm').disabled=true;message('در حال محاسبه مسیر…');try{const data=await api('quote',body);if(rev!==generation)return;route=data.route;tariff=data.tariff;quote=data.id;confirmedFare=data.total;draw();fit();message('مسیر تأیید شد. بلیت آماده صدور است.')}catch(e){if(rev===generation){route=null;draw();message(e.message.includes('fetch')?'ارتباط با مسیریاب برقرار نشد. دوباره تلاش کنید.':e.message)}}finally{working=false;$('confirm').disabled=false;metrics()}};
function paper(ticket){
 const fields=[
  ['شمارهٔ بلیت',ticket.number.toLocaleString('fa-IR',{useGrouping:false})],
  ['زمان صدور',new Date(ticket.time).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})],
  ['مبدأ',ticket.points[0].name],['مقصد',ticket.points[1].name],
  ['مسافت واقعی',fmt(ticket.distance/1000,3)+' کیلومتر'],
 ];
 if(ticket.baseFare!=null){
  fields.push(['مبلغ پایه',fmt(ticket.baseFare)+' تومان'],['نرخ هر کیلومتر',fmt(ticket.rate)+' تومان'],['هزینهٔ مسافت',fmt(ticket.total-ticket.baseFare)+' تومان']);
 }else{
  if(ticket.billedDistance!=null&&ticket.billedDistance!==ticket.distance)
   fields.push(['مسافت قابل‌محاسبه',fmt(ticket.billedDistance/1000,3)+' کیلومتر']);
  fields.push(['نرخ هر کیلومتر',fmt(ticket.rate)+' تومان'],['افزایش مدیریت',fmt(ticket.extra,2)+'٪']);
 }
 const root=$('paper');
 const title=document.createElement('h2');title.textContent='بلیت تاکسی راه‌آهن قم';
 root.replaceChildren(title);
 for(const [label,value] of fields){
  const row=document.createElement('p'),heading=document.createElement('span'),content=document.createElement('b');
  heading.textContent=label;content.textContent=value;row.append(heading,content);root.append(row);
 }
 const total=document.createElement('h3');total.textContent='کرایه سفر '+fmt(ticket.total)+' تومان';root.append(total);
 root.hidden=false;
}
$('print').onclick=async()=>{
 if(!quote||working)return;
 const rev=generation;
 working=true;metrics();$('confirm').disabled=true;
 try{
  const ticket=issued||await api('issue',{id:quote});if(rev!==generation)return;
  issued=ticket;paper(ticket);
  if(document.fonts)await document.fonts.ready;
  if(rev!==generation)return;
  message('بلیت شمارهٔ '+fmt(ticket.number)+' صادر شد. برای چاپ دوباره، «چاپ مجدد بلیت» را بزنید.');
  window.print();
 }catch(e){
  if(rev===generation){
   if(!activeQuotes.has(quote)){quote=null;confirmedFare=null;}
   message(e.message);
  }
 }
 finally{working=false;$('confirm').disabled=false;metrics()}
};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('sell').onclick=()=>$('origin').focus();
function applyTariff(config){
 if(tariff&&config.revision<tariff.revision)return;
 const changed=tariff&&(config.baseFare!==tariff.baseFare||config.rate!==tariff.rate);
 tariff=config;
 updateTariffPublication();
 if(changed&&quote&&!issued){
  activeQuotes.delete(quote);quote=null;confirmedFare=null;
  message('تعرفه تغییر کرده است. مسیر را دوباره تأیید کنید.');
 }
 metrics();
}
let refreshingTariff=false;
async function refreshTariff(){
 if(working||document.hidden||refreshingTariff)return;
 refreshingTariff=true;
 try{
  const latest=await api('tariff');
  if(!working)applyTariff(latest);
 }catch(error){
  if(!tariff)message(error.message);
 }finally{refreshingTariff=false}
}
let managerFareRevision=null,publicationRequested=false;
function updateTariffPublication(){
 $('tariffPublication').textContent=managerFareRevision===null?'':!tariff||tariff.revision<managerFareRevision?
  (publicationRequested?'درخواست انتشار به گیت‌هاب ارسال شد. تا پایان انتشار، تعرفهٔ قبلی فعال است.':
  'تعرفه ذخیره شده و در انتظار انتشار است. تا پایان انتشار، مبلغ قبلی برای همه اعمال می‌شود.'):
  'تعرفه منتشر شده و در صفحهٔ صدور بلیت در دسترس است.';
}
function openManagerPanel(config){
 managerFareRevision=config.revision;
 publicationRequested=false;
 updateTariffPublication();
 $('basePrice').value=fmt(config.baseFare);$('price').value=fmt(config.rate);
 $('tariffStatus').textContent='';$('tariffManage').showModal();
}
$('manage').onclick=async()=>{
 const button=$('manage');
 if(button.disabled)return;
 button.disabled=true;
 try{
  const config=await api('managerTariff');
  if(managerSignedIn()){openManagerPanel(config);return}
  const setup=config.setup;
  $('loginTitle').textContent=setup?'راه‌اندازی حساب مدیر':'ورود مدیر';
  $('loginNote').textContent=setup?'کد یک‌بارمصرف راه‌اندازی را وارد کنید و برای حساب مشترک مدیر یک رمز تعیین کنید.':'نام کاربری و رمز مدیر را وارد کنید.';
  $('loginSubmit').textContent=setup?'ساخت حساب و ورود':'ورود به پنل';
  $('managerPassword').autocomplete=setup?'new-password':'current-password';
  $('managerPassword').minLength=setup?12:0;
  $('loginForm').reset();
  $('activationLabel').hidden=!setup;
  $('activationCode').required=setup;
  if(setup)$('username').value='imensafar';
  $('loginError').textContent='';$('login').showModal();
 }catch(error){message(error.message)}
 finally{button.disabled=false}
};
$('loginForm').onsubmit=async e=>{
 e.preventDefault();
 const button=$('loginSubmit');if(button.disabled)return;
 button.disabled=true;$('loginError').textContent='';
 try{
  const config=await signInManager($('username').value.trim(),$('managerPassword').value,$('activationCode').value.trim().toLowerCase());
  if($('login').open){$('login').close();openManagerPanel(config)}else await signOutManager();
 }catch(error){$('loginError').textContent=error.message}
 finally{$('managerPassword').value='';$('activationCode').value='';button.disabled=false}
};
function readAmount(input){
 const value=normalizePlace(input.value).replace(/[٬,]/g,'');
 return /^\d+$/.test(value)?Number(value):NaN;
}
$('tariffForm').onsubmit=async e=>{
 e.preventDefault();
 const button=$('saveTariff');if(button.disabled)return;
 button.disabled=true;
 try{
  const config=await api('settings',{baseFare:readAmount($('basePrice')),rate:readAmount($('price'))});
  managerFareRevision=config.revision;
  publicationRequested=config.publishRequested===true;
  $('tariffStatus').textContent='';
  updateTariffPublication();
  void refreshTariff();
 }catch(error){
  if(!managerSignedIn()){$('tariffManage').close();message(error.message);}
  else $('tariffStatus').textContent=error.message;
 }
 finally{button.disabled=false}
};
$('logout').onclick=()=>{signOutManager();$('tariffManage').close();message('از حساب مدیر خارج شدید.')};
$('configurePublisher').onclick=()=>{
 $('publisherForm').reset();
 $('publisherStatus').textContent='';
 $('tariffManage').close();
 $('publisherDialog').showModal();
};
$('publisherDialog').addEventListener('close',()=>$('publisherForm').reset());
$('publisherForm').onsubmit=async event=>{
 event.preventDefault();
 const button=$('savePublisher');
 if(button.disabled)return;
 button.disabled=true;
 $('publisherStatus').textContent='';
 try{
  await api('publisher',{token:$('publisherToken').value.trim()});
  publicationRequested=true;
  $('publisherDialog').close();
  message('مجوز انتشار ثبت شد و درخواست انتشار به گیت‌هاب ارسال شد.');
  void refreshTariff();
 }catch(error){$('publisherStatus').textContent=error.message}
 finally{$('publisherToken').value='';button.disabled=false}
};
$('changePassword').onclick=()=>{
 $('passwordForm').reset();$('nextManagerUsername').value='imensafar';$('passwordError').textContent='';
 $('tariffManage').close();$('passwordDialog').showModal();
};
$('passwordDialog').addEventListener('close',()=>$('passwordForm').reset());
$('passwordForm').onsubmit=async e=>{
 e.preventDefault();
 const button=$('savePassword');if(button.disabled)return;
 button.disabled=true;$('passwordError').textContent='';
 try{
  await changeManagerCredentials($('nextManagerUsername').value.trim(),$('currentManagerPassword').value,$('nextManagerPassword').value);
  $('passwordDialog').close();message('مشخصات ورود مدیر ذخیره شد. دوباره وارد شوید.');
 }catch(error){
  if(!managerSignedIn()){$('passwordDialog').close();message(error.message);}
  else $('passwordError').textContent=error.message;
 }
 finally{button.disabled=false}
};
setInterval(refreshTariff,15000);
window.addEventListener('focus',refreshTariff);
document.addEventListener('visibilitychange',refreshTariff);
void refreshTariff();
const reportSelect=$('reportDaySelect');
function updateReportCount(){
 const tickets=groupTicketDays(readDemo().tickets).get(reportSelect.value)||[];
 $('reportCount').textContent=fmt(tickets.length)+' بلیت ثبت شده';
 $('downloadReport').disabled=!tickets.length;
}
$('exportExcel').onclick=()=>{
 const days=groupTicketDays(readDemo().tickets),today=reportDay();
 reportSelect.replaceChildren();
 for(const day of [...new Set([today,...days.keys()])].sort().reverse()){
  const label=reportLabelFormat.format(new Date(day+'T12:00:00Z'));
  reportSelect.add(new Option(day===today?'امروز · '+label:label,day));
 }
 updateReportCount();$('dailyReport').showModal();
};
reportSelect.onchange=updateReportCount;
$('downloadReport').onclick=()=>{
 const day=reportSelect.value;
 try{exportTrips(day,groupTicketDays(readDemo().tickets).get(day));$('dailyReport').close();message('درخواست دانلود اکسل ارسال شد.')}
 catch(error){$('reportCount').textContent=error.message}
};
async function checkDailyReport(){
 if(document.hidden||working)return;
 try{
  const day=await downloadClosedDay();
  if(day)message('درخواست دانلود اکسل روز گذشته ارسال شد. برای دریافت دوباره، گزارش روزانهٔ اکسل را باز کنید.');
 }catch{message('دانلود خودکار اکسل انجام نشد. از گزارش روزانهٔ اکسل دانلود کنید.')}
}
checkDailyReport();
setInterval(checkDailyReport,15000);
document.addEventListener('visibilitychange',checkDailyReport);
window.addEventListener('pageshow',checkDailyReport);

draw();metrics();
(async()=>{const rev=generation;try{const [g,r]=await Promise.all([fetch('./border.json').then(r=>r.json()),fetch('./initial-route.json').then(r=>r.json())]);border=g;const poly=g.coordinates[0].map(([x,y])=>[y,x]);map.setMaxBounds(L.latLngBounds(poly));L.polygon([[[-85,-180],[-85,180],[85,180],[85,-180]],poly],{fillColor:'#f2f3ef',fillOpacity:1,stroke:false,interactive:false}).addTo(map);if(rev===generation){route=r.routes[0];draw();fit();metrics()}}catch{message('بارگذاری اطلاعات کامل نشد. اتصال را بررسی کنید.')}})();
