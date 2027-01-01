'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const settle=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
function dom(){
 const nodes=new Map();
 class Element{
  constructor(id=''){this.id=id;this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.textContent='';this.events={};this.style={};this.children=[];this.classList={add(){},remove(){},toggle(){}};}
  addEventListener(name,fn){this.events[name]=fn;}
  querySelector(){return get('submit-button');}
  setAttribute(){} removeAttribute(){} focus(){} reset(){} add(node){this.children.push(node);}
  replaceChildren(...nodes){this.children=nodes;} append(...nodes){this.children.push(...nodes);} appendChild(node){this.children.push(node);}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);};
 const document={getElementById:id=>id.startsWith('submission-')||id==='payment-dialog'||id==='season-confirm-dialog'?null:get(id),
  querySelector:()=>get('shell'),querySelectorAll:()=>[],createElement:()=>new Element(),head:new Element()};
 return {get,nodes,document,Element};
}
function registration({open=true,result={status:'ok',reference:'THL-111111111111'},limit,names='Nama QA'}={}){
 const d=dom(),calls=[];
 d.get('daftar').hidden=true;d.get('google-login').hidden=true;
 Object.entries({packageId:'RM50',name:'Peserta QA',phone:'0191234567',names,email:'member@example.test'}).forEach(([k,v])=>d.get(k).value=v);
 const bytes=[37,80,68,70,45,49,46,52];
 d.get('proof').files=[{name:'slip.pdf',type:'application/pdf',size:8,slice:(a,b)=>({arrayBuffer:async()=>Uint8Array.from(bytes.slice(a,b)).buffer})}];
 const context=vm.createContext({
  document:d.document,window:{urusetiaConfig:{endpoint:'https://script.google.com/macros/s/QA/exec'}},
  location:{search:'?bantuan=1'},URLSearchParams,crypto:{randomUUID:()=> '12345678-1234-4123-8123-123456789abc'},
  sessionStorage:{getItem:()=> 'staff-session'},AbortSignal:{timeout:()=>({})},Uint8Array,
  Option:function(name,id){this.textContent=name;this.value=id;},
  FileReader:class{readAsDataURL(){this.result='data:application/pdf;base64,JVBERi0xLjQ=';this.onload();}},
  fetch:async(_url,options)=>{const p=JSON.parse(options.body);calls.push(p);return {ok:true,json:async()=>p.action==='urusetiaSession'?{status:'ok'}:p.action==='tahlilPackages'?{status:'ok',open,state:open?'open':'closed',season:{id:'1449H',name:'Ramadan 1449H',version:3,opensAt:'2027-11-21T11:00',closesAt:'2027-11-21T13:00'},packages:[{id:'RM50',name:'PAKEJ RM50',limit}]}:result};}
 });
 vm.runInContext(read('daftar.js'),context);
 const ready=async()=>{await settle();String(names).split('\n').forEach((v,i)=>{const row=d.get('names-list').children[i];if(row)row.children[1].value=v;});};
 return {...d,calls,ready};
}
test('assisted registration sends server-issued season ID and revision',async()=>{
 const f=registration();await f.ready();await f.get('daftar').events.submit({preventDefault(){}});
 const p=f.calls.find(p=>p.action==='tahlilAssistedRegister');
 assert.equal(p.seasonId,'1449H');assert.equal(p.seasonVersion,3);
 assert.equal(f.get('registration-title').textContent.includes('1449H'),true);
});
test('RM50 shows exactly its limit of numbered name boxes without an add button',async()=>{
 const f=registration({limit:5});await f.ready();
 assert.equal(f.get('names-list').children.length,5);assert.equal(f.get('names-add').hidden,true);
 assert.equal(f.get('names-list').children[4].children[0].textContent,'5');
});
test('unlimited package starts with five boxes and allows adding more',async()=>{
 const f=registration({});await f.ready();
 assert.equal(f.get('names-list').children.length,5);assert.equal(f.get('names-add').hidden,false);
 f.get('names-add').events.click();assert.equal(f.get('names-list').children.length,6);
});
test('several names in one box are rejected before upload',async()=>{
 const f=registration({limit:5,names:'Ali bin Abu, Siti binti Ahmad'});await f.ready();await f.get('daftar').events.submit({preventDefault(){}});
 assert.equal(f.calls.some(p=>p.action==='tahlilAssistedRegister'),false);
 assert.equal(f.get('status').textContent.includes('Satu kotak'),true);
 const g=registration({names:'Ahmad dan Siti'});await g.ready();await g.get('daftar').events.submit({preventDefault(){}});
 assert.equal(g.calls.some(p=>p.action==='tahlilAssistedRegister'),false);
});
test('names from boxes are sent one per line and empty boxes ignored',async()=>{
 const f=registration({limit:5,names:'Ali bin Abu\n\nSiti @ Ton binti Ahmad'});await f.ready();await f.get('daftar').events.submit({preventDefault(){}});
 const p=f.calls.find(p=>p.action==='tahlilAssistedRegister');
 assert.equal(p.names,'Ali bin Abu\nSiti @ Ton binti Ahmad');
});
test('empty name boxes stop submission',async()=>{
 const f=registration({names:''});await f.ready();await f.get('daftar').events.submit({preventDefault(){}});
 assert.equal(f.calls.some(p=>p.action==='tahlilAssistedRegister'),false);
});
test('cash payment submits without slip and marks method TUNAI',async()=>{
 const f=registration({});await f.ready();f.get('pay-cash').checked=true;f.get('proof').files=[];
 await f.get('daftar').events.submit({preventDefault(){}});
 const p=f.calls.find(p=>p.action==='tahlilAssistedRegister');
 assert.equal(p.paymentMethod,'TUNAI');assert.equal('file' in p,false);assert.equal('mime' in p,false);
 assert.equal(f.get('status').textContent.includes('tunai'),true);
});
test('online payment still requires a valid slip',async()=>{
 const f=registration({});await f.ready();f.get('proof').files=[];
 await f.get('daftar').events.submit({preventDefault(){}});
 assert.equal(f.calls.some(p=>p.action==='tahlilAssistedRegister'),false);
});
test('closed catalogue keeps registration hidden and identifies closure',async()=>{
 const f=registration({open:false});await settle();
 assert.equal(f.get('daftar').hidden,true);assert.equal(f.get('google-login').hidden,true);
 assert.equal(f.get('status').textContent.toLowerCase().includes('ditutup'),true);
});
test('stale session response stops resubmission and asks for refreshed session',async()=>{
 const f=registration({result:{status:'season_changed'}});await f.ready();await f.get('daftar').events.submit({preventDefault(){}});
 assert.equal(f.get('daftar').hidden,true);assert.equal(f.get('status').textContent.toLowerCase().includes('sesi'),true);
});
function staff(activeId='1448H',options={}){
 const d=dom(),calls=[],store=new Map([['tahlil-urusetia-session','staff-session']]);
 const items=[{id:'1448H',name:'Ramadan 1448H',version:1,active:true,enabled:true,receiptReady:true,opensAt:'2026-11-21T11:00',closesAt:'2026-11-21T13:00'},
 {id:'1449H',name:'Ramadan 1449H',version:2,active:false,enabled:false,receiptReady:false,opensAt:'2027-11-21T11:00',closesAt:'2027-11-21T13:00'}];
 const context=vm.createContext({
  document:d.document,window:{urusetiaConfig:{clientId:'test.apps.googleusercontent.com',endpoint:'https://script.google.com/macros/s/QA/exec'},confirm:()=>true},
  location:{pathname:'/urusetia.html',replace(){}},
  sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  AbortSignal:{timeout:()=>({})},URL,Option:function(name,id){this.textContent=name;this.value=id;},
  fetch:async(_url,requestOptions)=>{const p=JSON.parse(requestOptions.body);calls.push(p);
   if(p.action==='tahlilSeasonSave'&&options.activeAfterSave){activeId=options.activeAfterSave;items.forEach(s=>{s.active=s.id===activeId;});}
   if((p.action==='tahlilSeasonList'&&options.failCatalogue)||(p.action==='tahlilPaymentQueue'&&p.seasonId===options.failQueueOn))return {ok:true,json:async()=>({status:'error'})};
   return {ok:true,json:async()=>p.action==='urusetiaSession'?{status:'ok',email:'staff@example.test'}:p.action==='tahlilSeasonList'?{status:'ok',items,activeId}:p.action==='tahlilSeasonSave'?{status:'ok'}:p.action==='tahlilPaymentQueue'?{status:'ok',items:options.queueItems||[]}:{status:'ok',items:[],total:0}};
  }
 });
 vm.runInContext(read('urusetia.js'),context);return {...d,calls};
}
test('archive selection scopes both payment queue and history',async()=>{
 const f=staff();await settle();f.calls.length=0;f.get('season-view').value='1449H';
 assert.equal(typeof f.get('season-view').events.change,'function');
 await f.get('season-view').events.change();await settle();
 for(const action of ['tahlilPaymentQueue','tahlilReceiptHistory']){
  const p=f.calls.find(p=>p.action===action);assert.equal(p.seasonId,'1449H');
 }
});
test('settings save sends expected version and local date strings',async()=>{
 const f=staff();await settle();f.get('season-edit').value='1449H';f.get('season-edit').events.change();
 f.get('season-opens').value='2027-11-20T10:00';f.get('season-closes').value='2027-11-25T22:00';
 await f.get('season-form').events.submit({preventDefault(){}});await settle();
 const p=f.calls.find(p=>p.action==='tahlilSeasonSave');
 assert.equal(p.id,'1449H');assert.equal(p.version,2);assert.equal(p.opensAt,'2027-11-20T10:00');assert.equal(p.closesAt,'2027-11-25T22:00');
 assert.equal(p.activate,false);assert.equal(p.receiptReady,false);
});

test('first dashboard load selects the active season instead of always 1448H',async()=>{
 const f=staff('1449H');await settle();
 assert.equal(f.calls.find(p=>p.action==='tahlilPaymentQueue').seasonId,'1449H');
});
test('future season updates public labels and hides the old-year poster',async()=>{
 const d=dom(),poster=d.get('season-poster');poster.dataset={seasonPoster:'1448H'};
 d.document.querySelectorAll=()=>[d.get('season-name')];
 const context=vm.createContext({document:d.document,window:{urusetiaConfig:{endpoint:'https://script.google.com/macros/s/QA/exec'}},
  AbortSignal:{timeout:()=>({})},Intl,
  fetch:async()=>({ok:true,json:async()=>({status:'ok',open:true,state:'open',season:{id:'1449H',name:'Ramadan 1449H'},packages:[{id:'RM70',name:'PAKEJ RM70',price:70}]})})});
 vm.runInContext(read('season-public.js'),context);await settle();
 assert.equal(d.get('season-name').textContent,'Ramadan 1449H');assert.equal(poster.hidden,true);
 assert.equal(d.get('season-status').textContent.includes('dibuka'),true);
 assert.equal(d.get('season-packages').children.length,1);
});

test('failed season discovery leaves record panels empty with a retry message',async()=>{
 const f=staff('1449H',{failCatalogue:true});await settle();
 assert.equal(f.calls.some(p=>p.action==='tahlilPaymentQueue'||p.action==='tahlilReceiptHistory'),false);
 assert.equal(f.get('payment-queue').children.length,0);assert.equal(f.get('season-status').textContent.length>0,true);
});
test('season switch clears and disables stale payment forms even when fetch fails',async()=>{
 const f=staff('1448H',{queueItems:[{name:'Peserta QA',reference:'THL-111111111111',package:'Pakej QA',proof:'https://drive.google.com/file/d/mock/view'}],failQueueOn:'1449H'});
 await settle();const old=f.get('payment-queue').children[0];assert.equal(typeof old.events.submit,'function');
 old.children[3].children[0].valueAsNumber=50;
 f.get('season-view').value='1449H';const change=f.get('season-view').events.change();
 assert.equal(f.get('payment-queue').children.length,0);await change;await settle();
 await old.events.submit({preventDefault(){}});assert.equal(f.calls.some(p=>p.action==='tahlilApprovePayment'),false);
});
test('after activation a dashboard following the active season refreshes its panels',async()=>{
 const f=staff('1448H',{activeAfterSave:'1449H'});await settle();f.get('season-edit').value='1449H';f.get('season-edit').events.change();
 f.get('season-active').checked=true;await f.get('season-form').events.submit({preventDefault(){}});await settle();
 const queues=f.calls.filter(p=>p.action==='tahlilPaymentQueue');assert.equal(queues[queues.length-1].seasonId,'1449H');
 const p=f.calls.find(p=>p.action==='tahlilSeasonSave');assert.equal(p.expectedActiveId,'1448H');assert.equal(p.expectedActiveVersion,1);
});
