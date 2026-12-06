const DEMO_KEY='qom-rail-test-v1';
const activeQuotes=new Map();

function readDemo(){
 return JSON.parse(localStorage.getItem(DEMO_KEY))||{tariff:{rate:50000,extra:0},tickets:[]};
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
async function api(action,body){
 if(action==='tariff')return readDemo().tariff;
 if(action==='settings'){
  const {rate,extra}=body;
  if(!Number.isSafeInteger(rate)||rate<=0||rate>100000000||!Number.isFinite(extra)||extra<0||extra>1000)
   throw Error('نرخ و درصد افزایش را بررسی کنید.');
  return writeDemo(state=>{
   if(!managerSignedIn())throw Error('ابتدا وارد حساب مدیر شوید.');
   return state.tariff={rate,extra};
  });
 }
 if(action==='quote'){
  if(!body.points.every(p=>inside(p.pos)))throw Error('مبدأ و مقصد باید داخل استان قم باشند.');
  const route=await routeLocally(body.points);
  if(!route||route.distance<1)throw Error('مسیر خودرو پیدا نشد. نقطه‌ای نزدیک ورودی خیابان انتخاب کنید.');
  const tariff=readDemo().tariff,billedDistance=Math.max(1000,route.distance);
  const total=Math.round((billedDistance/1000)*tariff.rate*(1+tariff.extra/100));
  const id=crypto.randomUUID();
  activeQuotes.clear();
  activeQuotes.set(id,{points:body.points,distance:route.distance,billedDistance,...tariff,total});
  return {id,route,tariff,total};
 }
 if(action==='issue')return writeDemo(state=>{
  const previous=state.tickets.find(t=>t.id===body.id);
  if(previous)return previous;
  const quote=activeQuotes.get(body.id);
  if(!quote||quote.rate!==state.tariff.rate||quote.extra!==state.tariff.extra)
   throw Error('مسیر را دوباره تأیید کنید.');
  const ticket={...quote,id:body.id,number:(state.tickets.at(-1)?.number||0)+1,time:Date.now()};
  state.tickets.push(ticket);
  return ticket;
 });
 throw Error('درخواست ناشناخته است.');
}
function exportTrips(){
 const {tickets}=readDemo();
 if(!tickets.length)throw Error('هنوز بلیتی برای خروجی اکسل ثبت نشده است.');
 const headers=['شماره بلیت','زمان صدور (تهران)','مبدأ','مقصد','مسافت واقعی (کیلومتر)','مسافت مبنای کرایه (کیلومتر)','نرخ کیلومتر (تومان)','افزایش (درصد)','کرایه (تومان)'];
 const rows=tickets.map(t=>[t.number,new Date(t.time).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}),t.points[0].name,t.points[1].name,t.distance/1000,t.billedDistance/1000,t.rate,t.extra,t.total]);
 const sheet=XLSX.utils.aoa_to_sheet([headers,...rows]);
 sheet['!cols']=[12,25,29,30,22,25,24,18,24].map(wch=>({wch}));
 const book=XLSX.utils.book_new();
 book.Workbook={Views:[{RTL:true}]};
 XLSX.utils.book_append_sheet(book,sheet,'بلیت‌ها');
 XLSX.writeFile(book,'qom-taxi-tickets.xlsx',{compression:true});
}
