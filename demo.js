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
const fareService='https://qom-train-taxi-fares-api.finitering8.chatgpt.site';
let managerSession=null;
function managerSignedIn(){return managerSession!==null}
async function fareRequest(path,body,authorized=false){
 const headers={};
 if(body!==undefined)headers['Content-Type']='application/json';
 if(authorized&&managerSession)headers.Authorization='Bearer '+managerSession;
 const method=body===undefined?'GET':'POST';
 const attempts=method==='GET'?2:1;
 let response;
 for(let attempt=0;attempt<attempts;attempt++){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
   response=await fetch(fareService+path,{method,headers,
    body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:controller.signal});
   break;
  }catch{
   if(attempt===attempts-1)throw Error('ارتباط با سرویس تعرفه برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.');
  }finally{clearTimeout(timeout)}
 }
 if(response.status===204)return;
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data){
  if(authorized&&response.status===401)managerSession=null;
  throw Error(data?.error||'سرویس تعرفه در دسترس نیست. دوباره تلاش کنید.');
 }
 return data;
}
async function signOutManager(){
 if(!managerSession)return;
 const request=fareRequest('/logout',{},true);
 managerSession=null;
 await request.catch(()=>{});
}
async function signInManager(username,password,code){
 const data=await fareRequest(code?'/setup':'/login',{username,password,
  ...(code?{code,fare:localTariff()}:{})});
 managerSession=data.token;
 return data.tariff;
}
async function changeManagerCredentials(username,currentPassword,newPassword){
 await fareRequest('/credentials',{username,currentPassword,newPassword},true);
 managerSession=null;
}
function localTariff(){
 const {baseFare,rate}=readDemo().tariff||{};
 if(Number.isSafeInteger(baseFare)&&baseFare>=0&&baseFare<=100000000&&
    Number.isSafeInteger(rate)&&rate>0&&rate<=100000000)return {baseFare,rate};
}
function roundedFare({baseFare,rate},billedDistance){
 const totalInMilliTomans=baseFare*1000+billedDistance*rate;
 return Math.ceil(totalInMilliTomans/1000000)*1000;
}
async function publishedTariff(){
 try{
  const response=await fetch('./tariff.json',{cache:'no-store'});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!Number.isSafeInteger(data.baseFare)||data.baseFare<0||data.baseFare>100000000||
     !Number.isSafeInteger(data.rate)||data.rate<=0||data.rate>100000000||
     !Number.isSafeInteger(data.revision)||data.revision<1)throw Error();
  return {baseFare:data.baseFare,rate:data.rate,revision:data.revision};
 }catch{throw Error('تعرفهٔ منتشرشده بارگیری نشد. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.')}
}
async function api(action,body){
 if(action==='tariff')return publishedTariff();
 if(action==='managerTariff')return fareRequest('/tariff');
 if(action==='settings')return fareRequest('/settings',body,true);
 if(action==='publisher')return fareRequest('/publisher',body,true);
 if(action==='quote'){
  if(!body.points.every(p=>inside(p.pos)))throw Error('مبدأ و مقصد باید داخل استان قم باشند.');
  const route=await routeLocally(body.points);
  if(!route||route.distance<1)throw Error('مسیر خودرو پیدا نشد. نقطه‌ای نزدیک ورودی خیابان انتخاب کنید.');
  const tariff=await api('tariff'),billedDistance=route.distance<=1000?0:route.distance;
  const total=roundedFare(tariff,billedDistance);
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
  const tariff=await api('tariff');
  return writeDemo(state=>{
   const previous=state.tickets.find(t=>t.id===body.id);
   if(previous)return previous;
   if(quote.revision!==tariff.revision){
    activeQuotes.delete(body.id);
    throw Error('تعرفه تغییر کرده است. مسیر را دوباره تأیید کنید.');
   }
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
