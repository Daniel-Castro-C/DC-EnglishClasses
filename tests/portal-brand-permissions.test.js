const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../js/portal-brand.js'),'utf8');
function setup({role='student',userId='u1',testId,stored='2027',admin=false,globalIdentity='2026',authError=false,profileError=false,sidebar=true}={}){
 const storage=new Map();
 if(testId)storage.set('dc_teacher_student_test_id',testId);
 if(stored)storage.set('dc-portal-brand-preview',stored);
 let button=null,authListener,authCalls=0;
 const link={dataset:{portalStyles:'style.css'},href:'style.css',getAttribute(){return this.href;},setAttribute(k,v){this.href=v;}};
 const anchor={after(b){button=b;}};
 const doc={body:{dataset:{},classList:{contains:c=>c==='admin-crm'&&admin}},documentElement:{lang:'pt-BR'},
 querySelector:s=>s==='.sidebar #theme-toggle-container'?(sidebar?anchor:null):s==='#portal-brand-preview-shortcut'?button:null,
 querySelectorAll:s=>s==='link[data-portal-styles]'?[link]:[],createElement:()=>({querySelector:()=>({}),setAttribute(){},addEventListener(k,fn){this.click=fn;},remove(){button=null;}}),addEventListener(){},dispatchEvent(){}};
 const win={addEventListener(){}};
 const sb={auth:{onAuthStateChange(fn){authListener=fn;},async getUser(){authCalls++;return {data:{user:userId?{id:userId}:null},error:authError?new Error('unauthorized'):null};}},from(table){return {select(){return this;},eq(){return this;},async single(){return {data:{role},error:profileError?new Error('denied'):null};},async maybeSingle(){return {data:{value:globalIdentity},error:null};}}}};
 vm.runInNewContext(code,{window:win,document:doc,location:{pathname:admin?'/admin.html':'/home.html'},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sb,CustomEvent:function(){},console,setTimeout});
 return {brand:win.PortalBrand,storage,doc,link,button:()=>button,authCalls:()=>authCalls,signout(){authListener('SIGNED_OUT',null);},setUser(id){userId=id;}};
}
test('normal student cannot see shortcut or restore preview, even through direct invocation',async()=>{
 const p=setup();await p.brand.refresh();
 assert.equal(p.button(),null);assert.equal(p.storage.has('dc-portal-brand-preview'),false);assert.equal(p.doc.body.dataset.portalIdentity,'2026');assert.equal(p.authCalls(),0);
 p.brand.setPreview('2027');assert.equal(p.brand.state().preview,null);assert.equal(p.link.href,'style.css');
});
test('student cannot spoof teacher mode using a matching local session ID',async()=>{
 const p=setup({testId:'u1'});await p.brand.refresh();assert.equal(p.button(),null);assert.equal(p.brand.state().preview,null);
 p.brand.setPreview('2027');assert.equal(p.link.href,'style.css');
});
test('teacher test mode is permitted only with matching authenticated admin ID',async()=>{
 const p=setup({role:'admin',testId:'u1'});assert.equal(p.button(),null);await p.brand.refresh();assert.ok(p.button());assert.equal(p.link.href,'style-2027.css');
 p.button().click();assert.equal(p.link.href,'style.css');p.button().click();assert.equal(p.brand.state().preview,'2027');
 const q=setup({role:'admin',testId:'different'});await q.brand.refresh();assert.equal(q.button(),null);
});
test('teacher admin retains preview and can exit it',async()=>{
 const p=setup({role:'admin',admin:true,stored:null});await p.brand.refresh();assert.ok(p.button());p.brand.setPreview('2027');assert.equal(p.link.href,'style-2027.css');p.brand.setPreview(null);assert.equal(p.link.href,'style.css');
});
test('regular student uses officially activated identity without preview',async()=>{
 const p=setup({globalIdentity:'2027'});await p.brand.refresh();assert.equal(p.link.href,'style-2027.css');assert.equal(p.button(),null);p.brand.setPreview('2026');assert.equal(p.link.href,'style-2027.css');
});
test('errors and unauthenticated sessions fail closed',async()=>{
 for(const options of [{authError:true},{profileError:true},{userId:null},{role:'student'}]){const p=setup({role:'admin',admin:true,...options});await p.brand.refresh();assert.equal(p.button(),null);assert.equal(p.brand.state().preview,null);}
});
test('signout removes preview immediately',async()=>{
 const p=setup({role:'admin',admin:true});await p.brand.refresh();assert.ok(p.button());p.setUser(null);p.signout();assert.equal(p.button(),null);assert.equal(p.link.href,'style.css');assert.equal(p.storage.has('dc-portal-brand-preview'),false);
});
test('no sidebar, no preview',async()=>{
 const p=setup({role:'admin',admin:true,sidebar:false});await p.brand.refresh();assert.equal(p.brand.state().preview,null);assert.equal(p.button(),null);
});
