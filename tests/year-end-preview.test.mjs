import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync('js/year-end-preview-model.js','utf8'),ctx);
const M=ctx.window.YearEndPreview;
const plain=x=>JSON.parse(JSON.stringify(x));
const approved={last:40,completed:40,backup:true,review:true,code:'ENCERRAR'};
test('initial storage matches observed aggregate, with shared physical assets counted only once',()=>{
 const s=M.initial(),v=M.summaries(s);
 assert.equal(v.total,282552892);assert.equal(v.free,717447108);assert.equal(v.materials,268861794);assert.equal(v.count,423);
 const group=M.filterFiles(s,{owner:'Turma de teste'});assert.equal(group.length,1);assert.equal(group[0].links,2);
 const without=M.removeSelection(s,[group[0].id,group[0].id],true);
 assert.equal(M.summaries(without).total,v.total-group[0].bytes);assert.equal(M.summaries(s).total,v.total);
 assert.throws(()=>M.removeSelection(s,['d'],false));
 assert.equal(M.filterFiles(s,{orphan:true}).length,1);
 assert.deepEqual([69,70,85,95].map(M.warning),['Capacidade disponível','Atenção','Atenção alta','Crítico']);
});
test('year end requires explicit acknowledgement, valid counts and a confirmed backup',()=>{
 const s=M.initial();
 for(const d of [{backup:false},{review:false},{code:'CANCELAR'},{last:-1},{completed:40.5}]){
  assert.throws(()=>M.consolidate(s,'s1',{...approved,...d}));
 }
 assert.equal(s.students[0].archived,false);
});
test('starting from #40 preserves achievement milestones and counts the new lesson once',()=>{
 let s=M.consolidate(M.initial(),'s1',{...approved,removeMaterials:true});
 const a=s.students[0];assert.equal(a.last+1,41);assert.equal(a.completed,40);assert.equal(M.duration(40),'33h20m');
 assert.deepEqual(plain(a.earned),[10,30]);assert.equal(a.owed,1);assert.equal(a.words,24);assert.equal(a.guides,7);
 assert.equal(a.yearReview.completed,40);
 assert.equal(s.files.length,3);assert.ok(s.files.some(x=>x.id==='d'));assert.ok(s.files.some(x=>x.id==='f'));
 assert.throws(()=>M.consolidate(s,'s1',approved));
 s=M.addClass(s,'s1');
 assert.equal(s.students[0].last,41);assert.equal(s.students[0].completed,41);assert.equal(s.students[0].yearReview.completed,40);
 assert.deepEqual(plain(s.students[0].earned),[10,30]);assert.equal(s.students[0].owed,1);
});
test('manual correction of an imprecise history does not revoke an already achieved badge',()=>{
 const s=M.consolidate(M.initial(),'s1',{...approved,last:40,completed:29});
 assert.equal(s.students[0].last,40);assert.equal(s.students[0].completed,29);
 assert.deepEqual(plain(s.students[0].earned),[10,30]);
 const next=M.addClass(s,'s1');assert.deepEqual(plain(next.students[0].earned),[10,30]);
});
test('a new milestone does not change the annual snapshot',()=>{
 let s=M.consolidate(M.initial(),'s1',{...approved,last:49,completed:49});
 s=M.addClass(s,'s1');assert.deepEqual(plain(s.students[0].earned),[10,30,50]);assert.equal(s.students[0].yearReview.badges,2);
});
test('previewing is independent of activation and restoring the current theme',()=>{
 const initial=M.initial(),preview=M.previewBrand(initial,'2027');
 assert.equal(preview.brand,'2026');assert.equal(M.displayBrand(preview),'2027');
 assert.throws(()=>M.chooseBrand(preview,'2027',false));
 let active=M.chooseBrand(preview,'2027',true);assert.equal(active.brand,'2027');assert.equal(active.previewBrand,null);
 active=M.chooseBrand(active,'2026',true);assert.equal(M.displayBrand(active),'2026');
 assert.deepEqual(plain(active.students),plain(initial.students));
});
test('demo page never connects to live backend or persists state',()=>{
 const code=['admin-year-end-preview.html','js/year-end-preview-ui.js','js/year-end-preview-model.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
 assert.doesNotMatch(code,/supabase-js|supabaseClient|localStorage|sessionStorage|fetch\(|\.rpc\(|\.storage\.from\(/);
 assert.match(code,/logo-reversa\.svg/);assert.match(code,/portalConfirm\(/);
});
