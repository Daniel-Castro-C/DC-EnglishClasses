import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const edge=readFileSync('supabase/functions/cleanup-broadcast-attachments/index.ts','utf8');
const migration=readFileSync('supabase/migrations/20261215014900_broadcast_retention.sql','utf8');
function setup(rows,allowed=true){
 let handler;const calls=[];
 vm.runInNewContext(edge,{Response,Set,Deno:{env:{get:()=> 'https://example.test'},serve:fn=>handler=fn},fetch:async(url,options)=>{
  calls.push({url,method:options.method,body:JSON.parse(options.body)});
  return url.includes('/rpc/')?new Response(JSON.stringify(allowed?rows:[]),{status:allowed?200:403}):new Response(JSON.stringify(rows),{status:200});
 }});
 const run=(dry_run,token='x'.repeat(72))=>handler(new Request('https://example.test',{method:'POST',headers:{'x-cleanup-token':token,'Content-Type':'application/json'},body:JSON.stringify({dry_run,paths:['other/ignore.pdf']})}));
 return {calls,run};
}
test('broadcast link lasts twenty days and old links retain a separate cleanup grace period',()=>{
 const admin=readFileSync('js/admin.js','utf8');
 assert.ok(admin.includes('comunicados/v20/'));
 assert.ok(admin.includes('createSignedUrl(filePath, 60 * 60 * 24 * 20, { download: file.name })'));
 assert.ok(admin.includes('durante 20 dias após o envio deste comunicado'));
 assert.match(migration,/interval '20 days 1 hour' else interval '31 days'/);
 assert.match(migration,/not portal_private.file_referenced/);
 assert.match(migration,/portal_guard_broadcast_retention before delete/);
 assert.doesNotMatch(migration,/delete\s+from\s+storage\.objects/i);
});
test('cleanup dry run and invalid authorization cannot remove attachments',async()=>{
 const {calls,run}=setup([{path:'comunicados/v20/abc.pdf'}]);
 assert.equal((await run(false,'')).status,401);
 assert.equal(calls.length,0);
 assert.deepEqual(await (await run(true)).json(),{eligible:1,removed:0,dry_run:true});
 assert.equal(calls.length,1);
 const denied=setup([],false);assert.equal((await denied.run(false)).status,401);assert.equal(denied.calls.length,1);
});
test('cleanup removes only database-selected broadcast paths using Storage API',async()=>{
 const rows=[{path:'comunicados/v20/abc.pdf'},{path:'comunicados/123_old.pdf'}];
 const {calls,run}=setup(rows);
 assert.equal((await run(false)).status,200);
 assert.equal(calls.length,2);
 assert.equal(calls[1].method,'DELETE');
 assert.deepEqual(calls[1].body,{prefixes:rows.map(r=>r.path)});
 const invalid=setup([{path:'grammar/private.pdf'}]);
 assert.equal((await invalid.run(false)).status,500);assert.equal(invalid.calls.length,1);
});
