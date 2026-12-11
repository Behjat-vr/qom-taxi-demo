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
const demoTariff={baseFare:100000,rate:10000};
async function api(action,body){
 if(action==='tariff')return demoTariff;
 if(action==='quote'){
  if(!body.points.every(p=>inside(p.pos)))throw Error('مبدأ و مقصد باید داخل استان قم باشند.');
  const route=await routeLocally(body.points);
  if(!route||route.distance<1)throw Error('مسیر خودرو پیدا نشد. نقطه‌ای نزدیک ورودی خیابان انتخاب کنید.');
  const tariff=demoTariff,billedDistance=route.distance<=1000?0:route.distance;
  const total=tariff.baseFare+Math.round(billedDistance/1000*tariff.rate);
  const id=crypto.randomUUID();
  activeQuotes.clear();
  activeQuotes.set(id,{points:body.points,distance:route.distance,billedDistance,...tariff,total});
  return {id,route,tariff,total};
 }
 if(action==='issue')return writeDemo(state=>{
  const previous=state.tickets.find(t=>t.id===body.id);
  if(previous)return previous;
  const quote=activeQuotes.get(body.id);
  if(!quote||quote.rate!==demoTariff.rate||quote.baseFare!==demoTariff.baseFare)
   throw Error('مسیر را دوباره تأیید کنید.');
  const ticket={...quote,id:body.id,number:(state.tickets.at(-1)?.number||0)+1,time:Date.now()};
  state.tickets.push(ticket);
  return ticket;
 });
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
