import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const sql=fs.readFileSync('supabase-year-end-management.sql','utf8');
test('live storage uses admin RPCs, confirmed backup, exact object and link set, Storage API not SQL deletion',()=>{
 const js=fs.readFileSync('js/admin-year-end.js','utf8');
 assert.match(js,/portal_admin_storage_inventory/);assert.match(js,/link_ids:f.links.map/);
 assert.match(js,/storage.from\('materiais'\).remove/);
 assert.match(sql,/q.object_id=p_id/);assert.match(sql,/Os vínculos do arquivo mudaram/);
 assert.match(sql,/p_backup is distinct from true/);assert.doesNotMatch(sql,/delete from storage\.objects/i);
 for(const table of ['grammar_materials','material_requests','text_submissions'])assert.match(sql,new RegExp('public\\.'+table));
});
test('checkpoint retains history and only open-period titles are renumbered',()=>{
 assert.match(sql,/update public.lessons set archived_year=p_year/);assert.match(sql,/row_number.*\+base as n/);
 assert.match(sql,/greatest\(old_floor,old_n,p_completed\)/);assert.match(sql,/on conflict\(student_id,year\) do nothing/);
 assert.match(sql,/new.archived_year is not null/);
 assert.match(fs.readFileSync('js/admin-calendar-lessons.js','utf8'),/checkpoint\?\.last_number/);
});
test('brand preview remains local; activation writes through confirmed admin RPC',async()=>{
 const map=new Map(),calls=[],styles=[{dataset:{portalStyles:'style.css'},href:'style.css',getAttribute(){return this.href},setAttribute(k,v){this.href=v}}];
 const doc={body:{dataset:{}},documentElement:{matches:false},querySelectorAll:s=>s==='link[data-portal-styles]'?styles:[],querySelector:()=>null,dispatchEvent(){},addEventListener(){}};
 const sb={from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:{value:'2026'}}}}},async rpc(n,p){calls.push([n,p]);return {data:p.p_identity}}};
 const window={addEventListener(){}};
 vm.runInNewContext(fs.readFileSync('js/portal-brand.js','utf8'),{window,sb,document:doc,location:{pathname:'/admin.html'},sessionStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},CustomEvent:class{},console});
 await window.PortalBrand.refresh();
 window.PortalBrand.setPreview('2027');assert.equal(styles[0].href,'style-2027.css');assert.equal(calls.length,0);assert.equal(window.PortalBrand.state().active,'2026');
 window.PortalBrand.setPreview(null);assert.equal(styles[0].href,'style.css');
 await window.PortalBrand.activate('2027');assert.equal(styles[0].href,'style-2027.css');assert.equal(calls[0][0],'portal_set_visual_identity');assert.equal(calls[0][1].p_confirm,true);
 await window.PortalBrand.activate('2026');assert.equal(styles[0].href,'style.css');
});
test('older orphan recovery checks all live references and guards new references against queued deletion',()=>{
 const migration=fs.readFileSync('supabase-storage-orphans.sql','utf8');
 assert.match(migration,/grammar\|grammar-books\|comunicados/);
 assert.match(migration,/created_at < now\(\)-interval '24 hours'/);
 assert.match(migration,/updated_at < now\(\)-interval '24 hours'/);
 for(const table of ['resources','grammar_materials','material_requests','text_submissions'])assert.match(migration,new RegExp('not exists\\(select 1 from public\\.'+table));
 for(const table of ['grammar_materials','material_requests','text_submissions'])assert.match(migration,new RegExp('create trigger [^\\n]+ on public\\.'+table));
 assert.match(migration,/pg_advisory_xact_lock/);
 assert.match(migration,/material_cleanup_queue q where q.path=p and q.finished_at is null/);
 assert.doesNotMatch(migration,/delete from storage\.objects/i);
});
test('selection updates the live count and recomputes selected files before deletion',()=>{
 const js=fs.readFileSync('js/admin-year-end.js','utf8');
 assert.match(js,/function updateSelection\(\)/);
 assert.match(js,/selected.delete\(el.dataset.yeFile\);updateSelection\(\)/);
 assert.match(js,/onclick=async\(\)=>\{\s+const picked=pickedFiles\(\)/);
 assert.match(js,/id\('ye-backup'\).checked=false/);
});
