import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('js/student-journey.js','utf8');
function fixture(){
 const emitted=[],handlers={},images=[],canvases=[],texts=[],downloads=[],shares=[],events={};
 const logo={src:'icon-512.png',getAttribute(){return this.src}};
 function node(){return {disabled:true,textContent:'',addEventListener(name,fn){this[name]=fn}};}
 const share=node(),download=node(),status=node();
 const button={isConnected:true,addEventListener(name,fn){this[name]=fn},focus(){}};
 const dialog={open:false,querySelector(sel){return {'.annual-review-share':share,'.annual-review-download':download,'.annual-review-share-note':status}[sel]||null;},addEventListener(name,fn){this[name+'Action']=fn;},showModal(){this.open=true;},close(){this.open=false;this.closeAction();}};
 const holder={querySelector(sel){return sel==='dialog[open]'?(dialog.open?dialog:null):sel==='dialog'?dialog:button;},replaceChildren(){this.markup='';},set innerHTML(x){this.markup=x;}};
 const doc={body:{dataset:{portalIdentity:'2026'},appendChild(){}},querySelectorAll:()=>[logo],addEventListener(k,fn){(events[k]??=[]).push(fn)},removeEventListener(k,fn){events[k]=events[k].filter(x=>x!==fn)},createElement(tag){
  if(tag==='a')return {click(){downloads.push(this.download)},remove(){}};
  const ctx={createLinearGradient(){return {addColorStop(){}}},fillRect(){},strokeRect(){},save(){},beginPath(){},roundRect(){},clip(){},restore(){},drawImage(){},measureText(){return {width:100}},fillText(x){texts.push(x)},moveTo(){},lineTo(){},stroke(){}};
  const canvas={getContext(){return ctx},toBlob(fn,type){fn(new Blob(['png-fixture'],{type}));}};canvases.push(canvas);return canvas;
 }};
 class Image{set src(v){images.push(v);this.naturalWidth=512;this.naturalHeight=512;queueMicrotask(()=>this.onload());}}
 const navigator={canShare:()=>true,async share(data){shares.push(data);}};
 const ctx={window:{},document:doc,Image,location:{pathname:'/home.html'},navigator,File,Blob,setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);t.unref();return t},clearTimeout,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}}};
 vm.runInNewContext(source,ctx);
 return {J:ctx.window.StudentJourney,holder,button,dialog,share,download,status,doc,logo,events,images,canvases,texts,navigator,downloads,shares};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('logo precedes brand, changes with active identity, and swaps back',()=>{
 const f=fixture();
 assert.match(f.J.retrospectiveCard({completed:1},'pt',2026),/annual-review-logo.*icon-512\.png.*D\.C\. ENGLISH CLASSES/);
 f.doc.body.dataset.portalIdentity='2027';f.events['portal-brand-updated'][0]();
 assert.equal(f.logo.src,'landing/signature-mark-reversa.svg');
 assert.match(f.J.retrospectiveCard({completed:1},'pt',2026),/signature-mark-reversa\.svg/);
 f.doc.body.dataset.portalIdentity='2026';f.events['portal-brand-updated'][0]();assert.equal(f.logo.src,'icon-512.png');
});
test('story export is 1080×1920, uses shown indicators, never includes hidden Grammar Guides or identifying data',async()=>{
 const f=fixture(),stats={completed:46,saved:186,badges:2,guides:7,grammarUnlocked:false,student_id:'private-id',email:'private-email'};
 const blob=await f.J.exportRetrospective(stats,'pt',2026,'2027');
 assert.equal(blob.type,'image/png');assert.equal(f.canvases[0].width,1080);assert.equal(f.canvases[0].height,1920);
 assert.deepEqual(f.images,['landing/signature-mark-reversa.svg']);
 assert.ok(f.texts.includes('38h20m'));assert.ok(!f.texts.join(' ').includes('Grammar Guides'));assert.ok(!f.texts.join(' ').includes('private'));
 assert.ok(f.texts.includes('Parabéns pela sua evolução!'));
});
test('share acts only after preparation, sends an image through system share, and offers download fallback',async()=>{
 const f=fixture();
 f.J.mountRetrospective(f.holder,f.J.previewRetrospective(false,2026),'pt');
 assert.match(f.holder.markup,/Compartilhar retrospectiva/);assert.match(f.holder.markup,/Baixar imagem/);
 f.button.click();assert.equal(f.share.disabled,true);await flush();assert.equal(f.share.disabled,false);
 await f.share.click();assert.equal(f.shares.length,1);assert.equal(f.shares[0].files[0].name,'retrospectiva-dc-2026.png');assert.equal(f.shares[0].files[0].type,'image/png');assert.equal(f.downloads.length,0);
 f.navigator.canShare=()=>false;await f.share.click();assert.deepEqual(f.downloads,['retrospectiva-dc-2026.png']);
 // Canceling native sharing is not a download or publication.
 f.navigator.canShare=()=>true;f.navigator.share=async()=>{throw Object.assign(Error('cancel'),{name:'AbortError'})};await f.share.click();assert.equal(f.downloads.length,1);
 f.doc.body.dataset.portalIdentity='2027';for(const fn of f.events['portal-brand-updated'])fn();await flush();assert.equal(f.logo.src,'landing/signature-mark-reversa.svg');assert.ok(f.images.includes('landing/signature-mark-reversa.svg'));
 f.dialog.close();assert.equal(f.events['portal-brand-updated'].length,1);
});

test('annual title and metric labels use the first name only, safely, and leave the ordinary dashboard unchanged',async()=>{
 const f=fixture(),stats={completed:46,saved:186,badges:2};
 const card=f.J.retrospectiveCard(stats,'pt',2026,'  Ana Beatriz Silva  ');
 assert.match(card,/A jornada de Ana<br>no inglês em 2026/);assert.match(card,/Novas palavras salvas/);assert.doesNotMatch(card,/Beatriz|Silva/);
 assert.match(f.J.retrospectiveCard(stats,'pt',2026,'<img> Silva'),/&lt;img&gt;/);
 assert.match(f.J.retrospectiveCard(stats,'en',2026,'Ana Silva'),/Ana’s English journey<br>in 2026[\s\S]*New words saved/);
 assert.match(f.J.render(stats),/Palavras salvas/);assert.doesNotMatch(f.J.render(stats),/Novas palavras salvas/);
 await f.J.exportRetrospective(stats,'pt',2026,'2026',null,'Ana Beatriz Silva');
 assert.ok(f.texts.includes('A jornada de Ana'));assert.ok(f.texts.includes('no inglês em 2026'));assert.ok(!f.texts.includes('2026'));assert.ok(f.texts.includes('Novas palavras salvas'));assert.doesNotMatch(f.texts.join(' '),/Beatriz|Silva/);
});
