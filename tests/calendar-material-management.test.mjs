import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const ctx=vm.createContext({window:{},console});
vm.runInContext(readFileSync('js/admin-calendar-materials.js','utf8'),ctx);
const M=ctx.window.PortalCalendarMaterials,plain=v=>JSON.parse(JSON.stringify(v));
const path='turmas/g/shared.pdf',date='2026-12-01';
const resource=(id,file_path=path,type='ppt')=>({id,file_path,type});
const lesson=(id,student_id,resources,group_id='g',lesson_date=date,archived_year=null)=>({id,student_id,resources,group_id,lesson_date,archived_year});
const anchor=resource('r1'),report=resource('rep','a/l/report.pdf','rep');
const rows=[lesson('l1','a',[anchor,report]),lesson('l2','b',[resource('r2'),resource('r3','b/l/report.pdf','rep')]),lesson('l3','c',[resource('r4')],'other'),lesson('l4','a',[resource('r5')],'g','2026-12-02'),lesson('l5','d',[resource('r6')],'g',date,2025)];
const group={groupId:'g',date},individual={studentId:'a',date};
test('collective changes cover only active recipients of same group/date/path/type; individual changes only one link',()=>{
 assert.deepEqual(plain(M.targets(rows,anchor,group).map(r=>r.id)),['r1','r2']);
 assert.deepEqual(plain(M.targets(rows,anchor,individual).map(r=>r.id)),['r1']);
 assert.deepEqual(plain(M.targets(rows,report,group).map(r=>r.id)),['rep']);
});
function mock(){
 const calls=[], filters=[];
 const client={from(table){if(table==='lessons')return {select(){return this},eq(){return this},is(){return this},then(resolve){return Promise.resolve(resolve({data:rows}));}};
 assert.equal(table,'resources');
 const q={in(k,v){filters.push([k,plain(v)]);return this},eq(k,v){filters.push([k,v]);return this},select(){return {data:filters.find(x=>x[0]==='id')[1].map(id=>({id}))}}};
 return {update(updates){calls.push(['update',plain(updates)]);return q},delete(){calls.push(['delete']);return q}};
 },storage:{from(bucket){assert.equal(bucket,'materiais');return {upload:async(p,f,o)=>{calls.push(['upload',p,o.upsert]);return {}},remove(){throw Error('must never directly remove shared files')}}}}};
 return {client,calls,filters};
}
test('collective replacement uploads once then updates all selected links in one statement',async()=>{
 const {client,calls,filters}=mock();
 const expected=M.targets(rows,anchor,group);
 assert.equal(await M.change(client,anchor,group,expected,{mode:'edit',name:'Corrected',file:{name:'new.pdf',size:10},uuid:()=> 'unique'}),2);
 assert.deepEqual(calls,[['upload','turmas/g/unique_new.pdf',false],['update',{name:'Corrected',file_path:'turmas/g/unique_new.pdf'}]]);
 assert.deepEqual(filters,[['id',['r1','r2']],['lesson_id',['l1','l2']],['file_path',path],['type','ppt']]);
});
test('individual replacement creates private copy and never updates other recipient',async()=>{
 const {client,calls,filters}=mock();
 await M.change(client,anchor,individual,M.targets(rows,anchor,individual),{mode:'edit',name:'Individual',file:{name:'new.pdf',size:10},uuid:()=> 'unique'});
 assert.deepEqual(calls,[['upload','a/l1/unique_new.pdf',false],['update',{name:'Individual',file_path:'a/l1/unique_new.pdf'}]]);
 assert.deepEqual(filters[0],['id',['r1']]);
});
test('individual deletion detaches only own link; stale target list stops before mutation',async()=>{
 const {client,calls,filters}=mock();
 await assert.rejects(M.change(client,anchor,group,M.targets(rows,anchor,individual),{mode:'delete'}),/vínculos mudaram/);
 assert.deepEqual(calls,[]);
 await M.change(client,anchor,individual,M.targets(rows,anchor,individual),{mode:'delete'});
 assert.deepEqual(calls,[['delete']]);assert.deepEqual(filters[0],['id',['r1']]);
});
test('group and individual consultations expose material controls but consolidated history remains read only',()=>{
 const s=readFileSync('js/admin-calendar-lessons.js','utf8'),c=readFileSync('js/admin-calendar-test.js','utf8');
 assert.match(s,/materialManage=manage/);assert.match(s,/materialManage&&l.archived_year==null/);
 assert.match(s,/ccManageMaterial\(this,&quot;edit&quot;\)/);assert.match(s,/ccManageMaterial\(this,&quot;delete&quot;\)/);
 assert.match(c,/ccLessonConsultation\(ctx,date,ctx.lessons.filter\(l=>l.lesson_date===date\),false,true\)/);
 assert.match(c,/closedContext\(ctx,date\).*ccLessonConsultation\(ctx,date,ctx.lessons.filter\(l=>l.lesson_date===date\),false\)/);
 assert.match(readFileSync('admin.html','utf8'),/js\/admin-calendar-materials\.js/);
});

test('material cards give titles and action buttons independent full-width rows in both identities',()=>{
 for(const path of ['admin-crm.css','admin-crm-2027.css']){
  const css=readFileSync(path,'utf8');
  assert.match(css,/\.admin-crm \.cc-material-card\{[^}]*display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/\.admin-crm \.cc-material-info\{[^}]*min-width:0;overflow-wrap:anywhere/);
  assert.match(css,/\.admin-crm \.cc-material-actions\{[^}]*flex-wrap:wrap/);
  assert.match(css,/\[data-material-editor\]\[hidden\]\{display:none\}/);
  assert.doesNotMatch(css,/\.admin-crm \.cc-material-card\{[^}]*display:flex/);
 }
 const html=readFileSync('js/admin-calendar-lessons.js','utf8');
 assert.doesNotMatch(html,/cc-material-card" style="flex-wrap:wrap"/);
});
