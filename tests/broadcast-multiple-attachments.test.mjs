import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('js/admin.js','utf8');
const block=source.slice(source.indexOf('let broadcastAttachments = [];'),source.indexOf('async function refreshStudents(){'));
const file=(name,size=10)=>({name,size,lastModified:1});
function fixture({failUpload=0,failLink=0,confirm=true}={}){
 const fields={'broadcast-subject':{value:'Subject'},'broadcast-message':{value:'Message'},'broadcast-file':{value:'',files:[]},'broadcast-btn':{disabled:false},'broadcast-attachments':{innerHTML:''},'broadcast-feedback':{}};
 const uploads=[],signed=[],removed=[],sent=[],prompts=[];let n=0;
 const bucket={async upload(path,f){uploads.push({path,f});return {error:uploads.length===failUpload?Error('upload'):null}},async createSignedUrl(path,ttl,options){signed.push({path,ttl,options});return signed.length===failLink?{error:Error('signed')}:{data:{signedUrl:'https://storage.example.invalid/'+path+'?token=abc&download=yes'}}},async remove(paths){removed.push([...paths]);return {error:null}}};
 const context={document:{getElementById:k=>fields[k],querySelectorAll:()=>[{value:'student'},{value:'teacher-test'}]},students:[{id:'student',email:'student@example.invalid',full_name:'Student'},{id:'teacher-test',email:'not-used@example.invalid',is_test_profile:true}],TEACHER_TEST_EMAIL:'test@example.invalid',sb:{storage:{from:()=>bucket}},STORAGE_BUCKET:'materiais',crypto:{randomUUID:()=>String(++n)},portalConfirm:async p=>{prompts.push(p);return confirm},sendLessonNotification:async(...args)=>{sent.push(args);return {ok:true}},portalEmailBrand:()=>({accent:'#557B64',muted:'#5D6F66'}),escapeHtml:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),console:{error(){}}};
 vm.runInNewContext(block,context);
 const add=(...files)=>{fields['broadcast-file'].files=files;context.addBroadcastAttachments(fields['broadcast-file'])};
 return {context,fields,uploads,signed,removed,sent,prompts,add};
}
test('broadcast accepts multiple files, repeated selections, and individual removal',()=>{
 assert.match(block,/type="file" multiple onchange="addBroadcastAttachments\(this\)"/);
 const h=fixture();h.add(file('Slides.pdf'),file('Exercises.pdf'));h.add(file('Slides.pdf'),file('<Guide>.pdf'));
 assert.equal((h.fields['broadcast-attachments'].innerHTML.match(/Remover<\/button>/g)||[]).length,3);
 assert.match(h.fields['broadcast-attachments'].innerHTML,/&lt;Guide&gt;\.pdf/);
 h.context.removeBroadcastAttachment(1);assert.doesNotMatch(h.fields['broadcast-attachments'].innerHTML,/Exercises/);
});
test('one signed link for each file, shared by all selected recipients, with 20 day lifetime',async()=>{
 const h=fixture();h.add(file('Slides.pdf'),file('<Guide>.pdf'));await h.context.sendBroadcast();
 assert.equal(h.uploads.length,2);assert.equal(h.signed.length,2);assert.equal(h.sent.length,2);
 for(const x of h.signed){assert.equal(x.ttl,60*60*24*20);assert.match(x.path,/^comunicados\/v20\//)}
 assert.equal(h.sent[1][0],'test@example.invalid');assert.equal(h.sent[0][4],h.sent[1][4]);
 assert.match(h.sent[0][4],/Slides\.pdf/);assert.match(h.sent[0][4],/&lt;Guide&gt;\.pdf/);assert.match(h.sent[0][4],/token=abc&amp;download=yes/);
 assert.equal((h.sent[0][4].match(/Baixar anexo/g)||[]).length,2);assert.match(h.sent[0][4],/20 dias/);
 assert.equal(h.fields['broadcast-attachments'].innerHTML,'');assert.equal(h.fields['broadcast-btn'].disabled,false);
});
test('failed upload or link aborts sending, cleans only uploaded paths and retains selection',async()=>{
 for(const options of [{failUpload:2},{failLink:2}]){
  const h=fixture(options);h.add(file('A.pdf'),file('B.pdf'));await h.context.sendBroadcast();
  assert.equal(h.sent.length,0);assert.equal(h.removed.length,1);assert.equal(h.removed[0].length,options.failUpload?1:2);
  assert.match(h.fields['broadcast-feedback'].textContent,/Nenhum comunicado foi enviado/);
  assert.match(h.fields['broadcast-attachments'].innerHTML,/A\.pdf/);assert.equal(h.fields['broadcast-file'].disabled,false);
 }
});
test('no attachment, single attachment and cancelled broadcast remain supported',async()=>{
 const none=fixture();await none.context.sendBroadcast();assert.equal(none.uploads.length,0);assert.equal(none.sent[0][4],'');
 const one=fixture();one.add(file('A.pdf'));await one.context.sendBroadcast();assert.match(one.sent[0][4],/Este arquivo estará disponível/);assert.equal(one.uploads.length,1);
 const cancel=fixture({confirm:false});cancel.add(file('A.pdf'),file('B.pdf'));await cancel.context.sendBroadcast();assert.equal(cancel.uploads.length,0);assert.equal(cancel.sent.length,0);assert.equal(cancel.fields['broadcast-file'].disabled,false);
});
test('Signature sidebar logo is smaller and centered in canonical and generated CSS',()=>{
 for(const path of ['style-2027.css','landing/visitor-signature.css']){
  const css=fs.readFileSync(path,'utf8');assert.match(css,/\.sidebar \.side-brand\{display:block;text-align:center;/);assert.match(css,/\.sidebar \.side-brand img\.logo\{width:112px;[^}]*margin:0 auto 9px\}/);
 }
});
