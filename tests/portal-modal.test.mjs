import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('js/portal-modal.js','utf8');
function harness(lang='pt-BR'){
 const handlers=new Map(),els=new Map();let focused=null;
 const make=()=>({textContent:'',hidden:false,isConnected:true,addEventListener(evt,fn){this[evt]=fn},focus(){focused=this}});
 const dialog={dataset:{},open:false,setAttribute(){},querySelector(sel){if(!els.has(sel))els.set(sel,make());return els.get(sel)},addEventListener(evt,fn){handlers.set(evt,fn)},showModal(){this.open=true},close(){this.open=false;queueMicrotask(()=>handlers.get('close')())}};
 const opener=make(),window={};
 vm.runInNewContext(src,{window,queueMicrotask,document:{documentElement:{lang},body:{append(){}},createElement(){return dialog},activeElement:opener}});
 return {window,dialog,els,opener,focused:()=>focused,escape:()=>handlers.get('cancel')({preventDefault(){}}),click:sel=>els.get(sel).click()};
}
const tick=()=>new Promise(resolve=>queueMicrotask(resolve));
test('danger confirmation defaults to cancellation, waits for explicit confirmation, restores focus and never treats Esc as acceptance',async()=>{
 const h=harness(),a=h.window.portalConfirm('Excluir este material?');
 assert.equal(h.dialog.open,true);assert.equal(h.dialog.dataset.kind,'danger');
 assert.equal(h.focused(),h.els.get('.portal-dialog-cancel'));
 h.escape();assert.equal(await a,false);assert.equal(h.focused(),h.opener);
 const b=h.window.portalConfirm('Excluir este material?');h.click('.portal-dialog-accept');assert.equal(await b,true);
});
test('notices preserve void return, queue behind a confirmation, use textContent and localize buttons',async()=>{
 const h=harness('en-US'),first=h.window.portalConfirm('Delete this file?');
 assert.equal(h.window.portalAlert('<img src=x> Could not save.'),undefined);
 assert.equal(h.els.get('#portal-dialog-message').textContent,'Delete this file?');
 h.click('.portal-dialog-cancel');assert.equal(await first,false);await tick();
 assert.equal(h.els.get('#portal-dialog-message').textContent,'<img src=x> Could not save.');
 assert.equal(h.dialog.dataset.kind,'error');assert.equal(h.els.get('.portal-dialog-cancel').hidden,true);
 assert.equal(h.els.get('.portal-dialog-accept').textContent,'OK');h.click('.portal-dialog-accept');
});
test('all portal pages that use the shared scripts load modal styles and script; native action dialogs are gone',()=>{
 for(const p of fs.readdirSync('.').filter(p=>p.endsWith('.html')&&p!=='email-template-emailjs.html')){
  const html=fs.readFileSync(p,'utf8');assert.match(html,/href="portal-modal.css"/,p);assert.match(html,/src="js\/portal-modal.js"/,p);assert.doesNotMatch(html,/\b(?:alert|confirm|prompt)\s*\(/,p);
 }
 for(const p of fs.readdirSync('js').filter(p=>p.endsWith('.js')))assert.doesNotMatch(fs.readFileSync('js/'+p,'utf8'),/\b(?:alert|confirm|prompt)\s*\(/,p);
 assert.match(fs.readFileSync('js/admin-calendar-test.js','utf8'),/beforeunload/);
});
