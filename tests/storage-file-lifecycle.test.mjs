import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const sql=readFileSync('supabase-storage-file-lifecycle.sql','utf8');
const source=readFileSync('js/admin-year-end.js','utf8');

test('deletion queues both grammar languages, cascade and replacement only after final references are checked',()=>{
 for(const t of ['resources','grammar_materials','material_requests','text_submissions','app_settings','portal_lesson_plans'])assert.ok(sql.includes("'"+t+"'"));
 assert.match(sql,/p_row->>'file_path_en'/);
 assert.match(sql,/deferrable initially deferred/);
 assert.match(sql,/if portal_private.file_referenced\(b,p\) then continue/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/q.object_id=p_id/);
 assert.match(sql,/o.id=q.object_id/);
 assert.match(sql,/auth.uid\(\) is null or not coalesce\(public.is_admin\(\),false\)/);
 assert.match(sql,/comunicados\/%/);
 assert.doesNotMatch(sql,/delete from storage\.objects/i);
});
function fixture({fail=false,blocked=false,silentRls=false}={}){
 let queue=[{bucket:'materiais',path:'grammar/pt.pdf',ready:true},{bucket:'materiais',path:'grammar/en.pdf',ready:true},{bucket:'lesson-planning',path:'student/x/lesson',ready:true}];
 if(blocked)queue.push({bucket:'materiais',path:'shared.pdf',ready:false});
 const removed=[],alerts=[],window={};
 const sb={async rpc(name){assert.equal(name,'portal_admin_pending_file_cleanup');return {data:queue.slice()};},storage:{from(bucket){return {async remove(paths){removed.push({bucket,paths:[...paths]});if(fail)return {error:Error('offline')};if(!silentRls)queue=queue.filter(x=>x.bucket!==bucket||!paths.includes(x.path));return {};}};}}};
 vm.runInNewContext(source,{window,sb,console:{warn(){}},portalAlert:async m=>alerts.push(m)});
 return {flush:window.PortalYearEnd.flushDeletedFiles,removed,alerts,queue:()=>queue};
}
test('successful deletion removes both languages and planning files through correct storage buckets',async()=>{
 const f=fixture();assert.equal(await f.flush(),true);
 assert.deepEqual(f.removed.map(x=>x.bucket),['materiais','lesson-planning']);
 assert.deepEqual(f.removed[0].paths,['grammar/pt.pdf','grammar/en.pdf']);
 assert.equal(f.queue().length,0);assert.equal(f.alerts.length,0);
});
test('failed or silently denied Storage request stays pending, not reported as removed',async()=>{
 for(const opts of [{fail:true},{silentRls:true}]){
  const f=fixture(opts);assert.equal(await f.flush(),false);assert.equal(f.queue().length,3);assert.match(f.alerts[0],/pendente/);
 }
});
test('a still referenced queued object is never sent to the Storage delete API',async()=>{
 const f=fixture({blocked:true});assert.equal(await f.flush({silent:true}),false);
 assert.deepEqual(f.queue().map(x=>x.path),['shared.pdf']);assert.equal(f.alerts.length,0);
});
test('portal deletion entry points drain the durable queue after metadata operations',()=>{
 const admin=readFileSync('js/admin.js','utf8');
 for(const method of ['deleteGrammarMaterial','deleteLesson','deleteMaterialRequest','deleteResource','saveResourceEdit']){
  const body=admin.slice(admin.indexOf('async function '+method+'(')).split('\nasync function ')[0];
  assert.match(body,/PortalYearEnd.flushDeletedFiles/);
 }
 for(const file of ['js/textos-module.js','js/admin-calendar-test.js','js/admin-weekly-planning.js'])assert.match(readFileSync(file,'utf8'),/PortalYearEnd.flushDeletedFiles/);
});
