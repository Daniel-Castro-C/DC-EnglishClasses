import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
const source=readFileSync('js/admin-material-integrity.js','utf8');
function api(){const context=vm.createContext({window:{},console,Date,Set,Map,crypto:globalThis.crypto});vm.runInContext(source,context);return context.window.PortalMaterialIntegrity;}
const row=(id,path,student='a',archived_year=null)=>({id,lesson_id:'lesson',name:id,type:'pdf',file_path:path,student:'Student',lesson:{id:'lesson',student_id:student,title:'Class #1',archived_year}});
const plain=v=>JSON.parse(JSON.stringify(v));
test('integrity counts references, excludes archived and empty references, detects missing paths',()=>{
 const B=api(),rows=[row('ok','a/lesson/x.pdf'),row('shared','a/lesson/x.pdf'),row('missing','a/lesson/z.pdf'),row('archived','old','a',2025),row('empty','')];
 const result=B.summarize(rows,[{path:'a/lesson/x.pdf'}],'2026-12-15T00:00:00Z');
 assert.equal(result.total,3);assert.equal(result.healthy,2);assert.deepEqual(plain(result.missing.map(r=>r.id)),['missing']);
});
test('repair candidates are limited to unlinked files in the exact student and lesson folder',()=>{
 const B=api(),r=row('missing','a/lesson/gone.pdf'),f=(path,extra={})=>({path,eligible:true,links:[],pending:false,...extra});
 assert.deepEqual(plain(B.candidates(r,[f('a/lesson/correct.pdf'),f('b/lesson/private.pdf'),f('a/other/other.pdf'),f('a/lesson/linked.pdf',{links:[{}]}),f('a/lesson/queued.pdf',{pending:true}),f('a/lesson/protected.pdf',{eligible:false}),f(r.file_path)]).map(x=>x.path)),['a/lesson/correct.pdf']);
});
test('repair compares original reference and never relinks another student or deletes recovered files',async()=>{
 const B=api(),r=row('missing','a/lesson/gone.pdf'),eq=[],ops=[];
 let files=[{path:'a/lesson/correct.pdf',eligible:true,links:[],pending:false},{path:'b/lesson/private.pdf',eligible:true,links:[],pending:false}];
 const q={eq(k,v){eq.push([k,v]);return this},select(){return this},single:async()=>({data:{id:r.id}})};
 const client={rpc:async()=>({data:{files}}),storage:{from:()=>({upload:async()=>{throw Error('unexpected upload')},remove:async()=>{throw Error('unexpected deletion')}})},from:table=>{assert.equal(table,'resources');return {update:v=>{ops.push(v);return q},delete:()=>{ops.push('unlink');return q}}}};
 await assert.rejects(B.repair(client,r,{mode:'link',path:'b/lesson/private.pdf'}),/não elegível/);
 await B.repair(client,r,{mode:'link',path:'a/lesson/correct.pdf'});
 assert.deepEqual(plain(ops),[{file_path:'a/lesson/correct.pdf'}]);
 assert.deepEqual(eq,[['id','missing'],['lesson_id','lesson'],['file_path','a/lesson/gone.pdf']]);
 files.push({path:r.file_path});await assert.rejects(B.repair(client,r,{mode:'unlink'}),/voltou a existir/);assert.equal(ops.length,1);
});
test('preview reads existing admin inventory and pages every resource if new RPC has not been deployed',async()=>{
 const B=api(),offsets=[],calls=[];
 const client={rpc:async name=>{calls.push(name);return name==='portal_admin_material_integrity'?{error:{code:'PGRST202'}}:{data:{files:[{path:'a/lesson/ok.pdf'}]}}},from:table=>{assert.equal(table,'resources');return {select(){return this},is(){return this},order(){return this},range(a,b){offsets.push([a,b]);return {data:a?[]:Array.from({length:500},(_,i)=>({...row('id'+i,'a/lesson/ok.pdf'),lessons:{id:'lesson',student_id:'a',archived_year:null}}))}}}}};
 const result=await B.scan(client,{people:[{id:'a',full_name:'Student'}],force:true});
 assert.equal(result.total,500);assert.equal(result.healthy,500);assert.deepEqual(offsets,[[0,499],[500,999]]);
 assert.deepEqual(calls,['portal_admin_material_integrity','portal_admin_storage_inventory']);
});
test('permission errors are not masked by preview fallback',async()=>{
 const B=api();await assert.rejects(B.scan({rpc:async()=>({error:{code:'42501'}}),from(){throw Error('unexpected fallback')}},{force:true}),e=>e.code==='42501');
});
test('integrity UI is only loaded by admin; migration schedules read-only daily scan and protects references',()=>{
 assert.match(readFileSync('admin.html','utf8'),/js\/admin-material-integrity\.js/);
 assert.doesNotMatch(readFileSync('aluno.html','utf8'),/admin-material-integrity/);
 assert.match(readFileSync('js/admin.js','utf8'),/crm-material-integrity/);
 assert.match(readFileSync('js/admin-year-end.js','utf8'),/ye-material-integrity/);
 const sql=readFileSync('supabase/migrations/20261215010500_material_integrity.sql','utf8');
 assert.match(sql,/portal_private\.file_referenced\(old\.bucket_id,old\.name\)/);
 assert.match(sql,/before delete or update of name,bucket_id on storage\.objects/i);
 assert.match(sql,/cron\.schedule\('portal-material-integrity-daily','0 9 \* \* \*'/);
 assert.match(sql,/auth\.uid\(\) is null or not coalesce\(public\.is_admin\(\),false\)/);
 assert.match(sql,/not exists\(select 1 from storage\.objects/);
 assert.doesNotMatch(sql,/delete from storage\.objects/i);
});
