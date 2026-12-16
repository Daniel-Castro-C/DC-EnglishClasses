import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const context=vm.createContext({window:{},crypto:globalThis.crypto});
vm.runInContext(readFileSync('js/grammar-book.js','utf8'),context);
const G=context.window.GrammarBook;
const pdf=new File(['%PDF-1.4\n%%EOF'],'Grammar Guides.pdf',{type:'application/pdf'});
const setup=()=>{
 const values=new Map();let failWrite=false;
 const files=new Map();
 const client={from(){return {select(){return this;},eq(column,key){this.key=key;return this;},async maybeSingle(){return {data:{value:values.get(this.key)}};},upsert:async row=>{if(failWrite)return {error:Error('write failed')};values.set(row.key,row.value);return {};}}}};
 const storage={async upload(path,file,options){assert.equal(options.upsert,false);files.set(path,file);return {};},async remove(paths){paths.forEach(p=>files.delete(p));return {};},async createSignedUrl(path,seconds,options){assert.ok(files.has(path));assert.equal(seconds,600);assert.equal(options.download,pdf.name);return {data:{signedUrl:'https://example.test/signed'}};}};
 return {client,storage,files,fail(){failWrite=true;}};
};
test('book is optional, uploads a PDF and replaces/removes only the previous book',async()=>{
 const {client,storage,files}=setup();
 assert.equal(await G.read(client,'a1a2_en'),null);
 const {book:first}=await G.publish(client,storage,pdf,'a1a2_en');
 assert.equal((await G.read(client,'a1a2_en')).path,first.path);
 assert.equal(await G.signedDownload(storage,first),'https://example.test/signed');
 const {book:second}=await G.publish(client,storage,pdf,'a1a2_en');
 assert.notEqual(first.path,second.path);assert.equal(files.size,1);
 assert.ok(files.has(second.path));await G.unpublish(client,storage,'a1a2_en');assert.equal(await G.read(client,'a1a2_en'),null);assert.equal(files.size,0);
});
test('invalid PDFs and failed metadata publication cannot replace the previous book',async()=>{
 const fixture=setup(),{client,storage,files}=fixture;
 const {book}=await G.publish(client,storage,pdf,'a1a2_en');
 await assert.rejects(G.publish(client,storage,new File(['not a pdf'],'file.pdf'),'a1a2_en'),/PDF válido/);
 fixture.fail();await assert.rejects(G.publish(client,storage,pdf,'a1a2_en'),/write failed/);
 assert.equal((await G.read(client,'a1a2_en')).path,book.path);assert.equal(files.size,1);
});
test('student grammar page has no ZIP action while individual downloads and admin ZIP are preserved',()=>{
 const student=readFileSync('js/guiasGramatica.js','utf8'),admin=readFileSync('js/admin.js','utf8');
 assert.doesNotMatch(student,/downloadAllGrammarMaterials|BulkMaterials\.download\(/);
 assert.match(student,/downloadGrammarMaterial/);assert.match(student,/GrammarBook\.signedDownload/);assert.match(student,/if\(!await isGrammarUnlocked\(\)\)/);
 assert.match(admin,/downloadAdminGrammar/);assert.match(admin,/GrammarBook\.publish/);
});

test('four editions are isolated by level and language',async()=>{
 const {client,storage,files}=setup();
 assert.equal(G.forLevel('basico').length,2);
 assert.equal(G.forLevel('intermediario').length,1);
 assert.equal(G.forLevel('avancado').length,1);
 const initial=new Map();
 for(const e of G.editions){const {book}=await G.publish(client,storage,pdf,e.id);initial.set(e.id,book.path);}
 assert.equal(files.size,4);
 await G.publish(client,storage,pdf,'a1a2_pt');
 assert.equal(files.size,4);
 assert.ok(!files.has(initial.get('a1a2_pt')));
 await G.unpublish(client,storage,'b1b2_en');
 assert.equal(files.size,3);
 assert.equal(await G.read(client,'b1b2_en'),null);
 for(const id of ['a1a2_en','c1plus_en'])assert.equal((await G.read(client,id)).path,initial.get(id));
 await assert.rejects(G.read(client,'unknown'),/Invalid book edition/);
});
