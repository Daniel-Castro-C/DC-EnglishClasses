import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const context=vm.createContext({window:{},crypto:globalThis.crypto});
vm.runInContext(readFileSync('js/grammar-book.js','utf8'),context);
const G=context.window.GrammarBook;
const pdf=new File(['%PDF-1.4\n%%EOF'],'Grammar Guides.pdf',{type:'application/pdf'});
const setup=()=>{
 let value='',failWrite=false;
 const files=new Map();
 const client={from(){return {select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{value}}),upsert:async row=>{if(failWrite)return {error:Error('write failed')};value=row.value;return {};}}}};
 const storage={async upload(path,file,options){assert.equal(options.upsert,false);files.set(path,file);return {};},async remove(paths){paths.forEach(p=>files.delete(p));return {};},async createSignedUrl(path,seconds,options){assert.ok(files.has(path));assert.equal(seconds,600);assert.equal(options.download,pdf.name);return {data:{signedUrl:'https://example.test/signed'}};}};
 return {client,storage,files,fail(){failWrite=true;}};
};
test('book is optional, uploads a PDF and replaces/removes only the previous book',async()=>{
 const {client,storage,files}=setup();
 assert.equal(await G.read(client),null);
 const {book:first}=await G.publish(client,storage,pdf);
 assert.equal((await G.read(client)).path,first.path);
 assert.equal(await G.signedDownload(storage,first),'https://example.test/signed');
 const {book:second}=await G.publish(client,storage,pdf);
 assert.notEqual(first.path,second.path);assert.equal(files.size,1);
 assert.ok(files.has(second.path));await G.unpublish(client,storage);assert.equal(await G.read(client),null);assert.equal(files.size,0);
});
test('invalid PDFs and failed metadata publication cannot replace the previous book',async()=>{
 const fixture=setup(),{client,storage,files}=fixture;
 const {book}=await G.publish(client,storage,pdf);
 await assert.rejects(G.publish(client,storage,new File(['not a pdf'],'file.pdf')),/PDF válido/);
 fixture.fail();await assert.rejects(G.publish(client,storage,pdf),/write failed/);
 assert.equal((await G.read(client)).path,book.path);assert.equal(files.size,1);
});
test('student grammar page has no ZIP action while individual downloads and admin ZIP are preserved',()=>{
 const student=readFileSync('js/guiasGramatica.js','utf8'),admin=readFileSync('js/admin.js','utf8');
 assert.doesNotMatch(student,/downloadAllGrammarMaterials|BulkMaterials\.download\(/);
 assert.match(student,/downloadGrammarMaterial/);assert.match(student,/GrammarBook\.signedDownload/);assert.match(student,/if\(!await isGrammarUnlocked\(\)\)/);
 assert.match(admin,/downloadAdminGrammar/);assert.match(admin,/GrammarBook\.publish/);
});
