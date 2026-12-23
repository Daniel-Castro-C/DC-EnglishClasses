import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('js/common.js','utf8');
function setup(rows=[],guest=false,language='pt'){
 const writes=[],store=new Map([['portal_lang',language]]);
 const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const c=vm.createContext({console,URLSearchParams,localStorage:storage,sessionStorage:storage,
  document:{addEventListener(){},write(){}},window:{__dcGuestDemo:guest,location:{pathname:'/home.html',search:''}},
  sb:{from(table){assert.equal(table,'student_menu_visits');return {select(){return this},async eq(k,v){return {data:rows.filter(x=>x.student_id===v),error:null}},async upsert(row,opts){assert.equal(opts.ignoreDuplicates,true);writes.push(row);rows.push(row);return {error:null}}}}}});
 vm.runInContext(source,c);
 return {c,writes,run:code=>vm.runInContext(code,c)};
}
test('new menu labels persist by account and are localized, with separate resource children',async()=>{
 const rows=[{student_id:'a',menu_key:'aulas'},{student_id:'b',menu_key:'perfil'}],a=setup(rows);
 a.run("studentPortalProfile({id:'a',role:'student',lesson_topics_seen_at:'old'})");
 await a.run("syncStudentMenuVisits('a',{})");
 assert.equal(a.writes[0].menu_key,'home');
 assert.equal(a.run("studentMenuIsNew('aulas')"),false);
 assert.equal(a.run("studentMenuIsNew('assuntos')"),false);
 assert.equal(a.run("studentMenuIsNew('perfil')"),true);
 assert.match(a.run("buildStudentTopNav('home',true,{})"),/NOVO/);
 a.c.window.location.pathname='/recursos';a.c.window.location.search='?s=texto';
 await a.run("syncStudentMenuVisits('a',{})");
 assert.equal(a.run("studentMenuIsNew('recursos:texto')"),false);
 assert.equal(a.run("studentMenuIsNew('recursos:vocab')"),true);
 const next=setup(rows,false,'en');
 next.run("studentPortalProfile({id:'a',role:'student'})");
 await next.run("syncStudentMenuVisits('a',{})");
 assert.equal(next.run("studentMenuIsNew('recursos:texto')"),false);
 assert.match(next.run("buildStudentTopNav('home',true,{})"),/NEW/);
 assert.doesNotMatch(next.run("buildStudentTopNav('home',true,{})"),/NOVO/);
});
test('guest never displays or records new labels; test account uses isolated session state',async()=>{
 const g=setup([],true);g.run("studentPortalProfile({id:'guest',role:'student'})");await g.run("syncStudentMenuVisits('guest',{})");
 assert.doesNotMatch(g.run("buildStudentTopNav('home',true,{})"),/nav-new-badge/);assert.equal(g.writes.length,0);
 const t=setup();t.c.sessionStorage.setItem('dc_teacher_student_test_id','teacher');
 t.run("studentPortalProfile({id:'teacher',role:'admin'})");await t.run("syncStudentMenuVisits('teacher',{})");
 assert.equal(t.run("studentMenuIsNew('home')"),false);assert.equal(t.writes.length,0);
});
