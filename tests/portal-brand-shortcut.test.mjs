import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync('js/portal-brand.js','utf8');
async function setup({admin=false,language='pt-BR',storage=new Map(),active='2026',testMode=false}={}){
 let button=null,globalIdentity=active;
 if(testMode)storage.set('dc_teacher_student_test_id','teacher');
 const role=admin||testMode?'admin':'student';
 const calls=[],styles=[{dataset:{portalStyles:'style.css'},href:'style.css',getAttribute(){return this.href},setAttribute(k,v){this.href=v}}];
 const anchor={after(el){button=el;}};
 const doc={body:{dataset:{},classList:{contains:()=>admin}},documentElement:{lang:language,matches:false},querySelector(s){return s==='.sidebar #theme-toggle-container'?anchor:s==='#portal-brand-preview-shortcut'?button:null},querySelectorAll(s){return s==='link[data-portal-styles]'?styles:[]},createElement(){let label={textContent:''},attrs={};return {querySelector:()=>label,setAttribute(k,v){attrs[k]=v},addEventListener(k,fn){this[k]=fn},remove(){button=null},label,attrs}},dispatchEvent(){},addEventListener(){}};
 const sb={auth:{onAuthStateChange(){},async getUser(){return {data:{user:{id:role==='admin'?'teacher':'student'}}}}},from(){return {select(){return this},eq(){return this},async single(){return {data:{role}}},async maybeSingle(){return {data:{value:globalIdentity}}}}},async rpc(n,p){calls.push([n,p]);globalIdentity=p.p_identity;return {data:globalIdentity}}};
 const window={addEventListener(){}};
 vm.runInNewContext(code,{window,sb,document:doc,location:{pathname:admin?'/admin.html':'/home.html'},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},CustomEvent:class{},console});
 await window.PortalBrand.refresh();
 return {brand:window.PortalBrand,button:()=>button,storage,doc,styles,calls,setGlobal:v=>{globalIdentity=v}};
}
for(const admin of [false,true])test((admin?'admin':'teacher test mode')+' can preview 2027 and return without any global change',async()=>{
 const h=await setup({admin,testMode:!admin});
 assert.equal(h.button().label.textContent,'Prévia da identidade 2027');
 h.button().click();
 assert.equal(h.styles[0].href,'style-2027.css');
 assert.equal(h.doc.body.dataset.portalIdentity,'2027');
 assert.equal(h.button().label.textContent,'Sair da prévia 2027');assert.equal(h.button().attrs['aria-pressed'],'true');
 assert.equal(h.brand.state().active,'2026');assert.equal(h.calls.length,0);
 const next=await setup({admin,testMode:!admin,storage:h.storage});
 assert.equal(next.styles[0].href,'style-2027.css');assert.equal(next.button().attrs['aria-pressed'],'true');
 next.button().click();assert.equal(next.styles[0].href,'style.css');assert.equal(next.storage.has('dc-portal-brand-preview'),false);assert.equal(next.calls.length,0);
});
test('teacher test mode shortcut follows language and is hidden once 2027 becomes the active identity',async()=>{
 const h=await setup({language:'en-US',testMode:true});
 assert.equal(h.button().label.textContent,'Preview 2027 identity');
 h.doc.documentElement.lang='pt-BR';h.brand.renderShortcut();assert.equal(h.button().label.textContent,'Prévia da identidade 2027');
 h.setGlobal('2027');await h.brand.refresh();assert.equal(h.button(),null);assert.equal(h.styles[0].href,'style-2027.css');
});

test('regular student cannot preview either identity even with stale local preview',async()=>{
 const storage=new Map([['dc-portal-brand-preview','2027']]);
 const h=await setup({storage});assert.equal(h.button(),null);assert.equal(h.styles[0].href,'style.css');assert.equal(storage.has('dc-portal-brand-preview'),false);
 h.brand.setPreview('2027');assert.equal(h.styles[0].href,'style.css');assert.equal(h.button(),null);
 h.setGlobal('2027');await h.brand.refresh();assert.equal(h.styles[0].href,'style-2027.css');assert.equal(h.button(),null);
});

test('publication clears active teacher preview in another open tab and hides shortcut',async()=>{
 for(const admin of [false,true]){
  const h=await setup({admin,testMode:!admin});
  h.button().click();assert.equal(h.brand.state().preview,'2027');
  h.setGlobal('2027');await h.brand.refresh();
  assert.equal(h.brand.state().preview,null);assert.equal(h.styles[0].href,'style-2027.css');assert.equal(h.button(),null);
  assert.equal(h.storage.has('dc-portal-brand-preview'),false);
  assert.equal(h.storage.has('dc-portal-brand-preview-base'),false);
 }
});
test('old session preview cannot override official identity on first load',async()=>{
 for(const value of ['2026','2027']){
  const storage=new Map([['dc-portal-brand-preview',value]]);
  const h=await setup({testMode:true,active:'2027',storage});
  assert.equal(h.brand.state().preview,null);assert.equal(h.button(),null);assert.equal(h.styles[0].href,'style-2027.css');
 }
});
test('deliberate admin comparison after publication stays local and clears on global rollback',async()=>{
 const h=await setup({admin:true,active:'2027'});assert.equal(h.button(),null);
 h.brand.setPreview('2026');assert.equal(h.styles[0].href,'style.css');assert.equal(h.brand.state().active,'2027');
 const next=await setup({admin:true,active:'2027',storage:h.storage});assert.equal(next.brand.state().preview,'2026');
 next.setGlobal('2026');await next.brand.refresh();assert.equal(next.brand.state().preview,null);assert.equal(next.styles[0].href,'style.css');
});
test('student pages contain no migration controls or transition labels',()=>{
 for(const page of ['index','home','aluno','perfil','assuntos','enviar-material','guias-gramatica','recursos','pergunte-ao-daniel','esqueci-senha','atualizar-senha']){
  const html=fs.readFileSync(page+'.html','utf8');
  assert.doesNotMatch(html,/portal-brand-preview-shortcut|ye-brand-activate|Prévia da identidade|Ativar identidade visual|Restaurar identidade visual|Preview 2027 identity|Migração global/i,page);
  assert.doesNotMatch(html,/js\/admin-year-end\.js/,page);
 }
});
