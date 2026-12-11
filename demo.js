const DEMO_KEY='qom-rail-test-v1';
const activeQuotes=new Map();

function readDemo(){
 return JSON.parse(localStorage.getItem(DEMO_KEY))||{tickets:[]};
}
function writeDemo(change){
 const update=()=>{
  const state=readDemo(),result=change(state);
  localStorage.setItem(DEMO_KEY,JSON.stringify(state));
  return result;
 };
 return navigator.locks?navigator.locks.request(DEMO_KEY,update):update();
}
let managerSession=null;
function managerSignedIn(){
 return managerSession!==null&&managerSession===readDemo().manager?.digest;
}
function signOutManager(){managerSession=null}
async function managerDigest(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const hash=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(salt),iterations:600000},key,256);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function signInManager(username,password){
 const manager=readDemo().manager;
 if(!manager){
  if(username.length<3||username.length>64||password.length<8||password.length>128)
   throw Error('نام کاربری باید ۳ تا ۶۴ و رمز عبور ۸ تا ۱۲۸ نویسه باشد.');
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));
  const digest=await managerDigest(password,salt);
  await writeDemo(state=>{
   if(state.manager)throw Error('حساب مدیر قبلاً ساخته شده است. دوباره وارد شوید.');
   state.manager={username,salt,digest};
  });
  managerSession=digest;
  return;
 }
 if(username!==manager.username||password.length>128||await managerDigest(password,manager.salt)!==manager.digest)
  throw Error('نام کاربری یا رمز عبور صحیح نیست.');
 managerSession=manager.digest;
}
async function changeManagerCredentials(username,currentPassword,newPassword){
 if(!managerSignedIn())throw Error('ابتدا وارد حساب مدیر شوید.');
 if(username.length<3||username.length>64)throw Error('نام کاربری باید ۳ تا ۶۴ نویسه باشد.');
 if(newPassword&&(newPassword.length<8||newPassword.length>128))throw Error('رمز جدید باید ۸ تا ۱۲۸ نویسه باشد.');
 const manager=readDemo().manager;
 if(currentPassword.length>128||await managerDigest(currentPassword,manager.salt)!==manager.digest)
  throw Error('رمز فعلی صحیح نیست.');
 const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));
 const digest=await managerDigest(newPassword||currentPassword,salt);
 await writeDemo(state=>{
  if(managerSession!==manager.digest||state.manager?.digest!==manager.digest)
   throw Error('نشست مدیر تغییر کرده است. دوباره وارد شوید.');
  state.manager={...manager,username,salt,digest};
 });
 signOutManager();
}
const defaultTariff={baseFare:100000,rate:10000};
function readTariff(state=readDemo()){
 const {baseFare,rate}=state.tariff||{};
 return Number.isSafeInteger(baseFare)&&baseFare>=0&&baseFare<=100000000&&
  Number.isSafeInteger(rate)&&rate>0&&rate<=100000000?{baseFare,rate}:defaultTariff;
}
async function api(action,body){
 if(action==='tariff')return readTariff();
 if(action==='settings'){
  const {baseFare,rate}=body;
  if(!Number.isSafeInteger(baseFare)||baseFare<0||baseFare>100000000||
     !Number.isSafeInteger(rate)||rate<=0||rate>100000000)
   throw Error('مبلغ پایه و نرخ مثبت هر کیلومتر را به تومان وارد کنید.');
  return writeDemo(state=>{
   if(!managerSignedIn())throw Error('برای تغییر تعرفه وارد حساب مدیر شوید.');
   return state.tariff={baseFare,rate};
  });
 }
 if(action==='quote'){
  if(!body.points.every(p=>inside(p.pos)))throw Error('مبدأ و مقصد باید داخل استان قم باشند.');
  const route=await routeLocally(body.points);
  if(!route||route.distance<1)throw Error('مسیر خودرو پیدا نشد. نقطه‌ای نزدیک ورودی خیابان انتخاب کنید.');
  const tariff=readTariff(),billedDistance=route.distance<=1000?0:route.distance;
  const total=tariff.baseFare+Math.round(billedDistance/1000*tariff.rate);
  const id=crypto.randomUUID();
  activeQuotes.clear();
  activeQuotes.set(id,{points:body.points,distance:route.distance,billedDistance,...tariff,total});
  return {id,route,tariff,total};
 }
 if(action==='issue'){
  const issued=readDemo().tickets.find(t=>t.id===body.id);
  if(issued)return issued;
  const quote=activeQuotes.get(body.id);
  if(!quote)throw Error('مسیر را دوباره تأیید کنید.');
  return writeDemo(state=>{
   const previous=state.tickets.find(t=>t.id===body.id);
   if(previous)return previous;
   const tariff=readTariff(state);
   if(quote.rate!==tariff.rate||quote.baseFare!==tariff.baseFare)
    throw Error('تعرفه تغییر کرده است. مسیر را دوباره تأیید کنید.');
   const ticket={...quote,id:body.id,number:(state.tickets.at(-1)?.number||0)+1,time:Date.now()};
   state.tickets.push(ticket);
   return ticket;
  });
 }
 throw Error('درخواست ناشناخته است.');
}
const reportDayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'});
const reportLabelFormat=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'full'});
function reportDay(time=Date.now()){
 const parts=Object.fromEntries(reportDayFormat.formatToParts(time).map(({type,value})=>[type,value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function groupTicketDays(tickets){
 const days=new Map();
 for(const ticket of tickets){
  const day=reportDay(ticket.time);
  if(!days.has(day))days.set(day,[]);
  days.get(day).push(ticket);
 }
 return days;
}
function exportTrips(day,tickets){
 if(!tickets?.length)throw Error('برای این روز بلیتی ثبت نشده است.');
 const headers=['شماره بلیت','زمان صدور (تهران)','مبدأ','مقصد','مسافت واقعی (کیلومتر)','مسافت مبنای کرایه (کیلومتر)','نرخ کیلومتر (تومان)','افزایش قبلی (درصد)','کرایه (تومان)','مبلغ پایه (تومان)'];
 const rows=tickets.map(t=>[t.number,new Date(t.time).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}),t.points[0].name,t.points[1].name,t.distance/1000,t.billedDistance/1000,t.rate,t.extra??null,t.total,t.baseFare??null]);
 const sheet=XLSX.utils.aoa_to_sheet([headers,...rows]);
 sheet['!cols']=[12,25,29,30,22,25,24,18,24,24].map(wch=>({wch}));
 const book=XLSX.utils.book_new();
 book.Workbook={Views:[{RTL:true}]};
 XLSX.utils.book_append_sheet(book,sheet,'بلیت‌ها');
 XLSX.writeFile(book,'qom-taxi-'+day+'.xlsx',{compression:true});
}
async function downloadClosedDay(){
 const today=reportDay(),state=readDemo();
 if(!state.dailyReport){
  return writeDemo(current=>{current.dailyReport??={from:today,issued:{}};});
 }
 const days=groupTicketDays(state.tickets);
 if(![...days.keys()].some(day=>day>=state.dailyReport.from&&day<today&&!state.dailyReport.issued[day]))return;
 return writeDemo(current=>{
  const grouped=groupTicketDays(current.tickets);
  const day=[...grouped.keys()].filter(day=>day>=current.dailyReport.from&&day<today&&!current.dailyReport.issued[day]).sort().at(-1);
  if(!day)return;
  exportTrips(day,grouped.get(day));
  current.dailyReport.issued[day]=true;
  return day;
 });
}
