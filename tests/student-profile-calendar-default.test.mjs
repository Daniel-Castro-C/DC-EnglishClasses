import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync('js/admin.js','utf8');
test('opening any student selects Calendar and lessons, regardless of previous tab',async()=>{
 const source=code.slice(code.indexOf('async function openStudent('),code.indexOf('async function loadLessonsFor('));
 const ctx={students:[{id:'a'},{id:'b'}],currentTab:'perfil',currentStudent:null,currentView:'home',renderNav(){},loadLessonsFor:async()=>{},refreshPendingCounts:async()=>{},renderStudentDetail(){},ccOpenSuggested(){},ccLessonHistory(){}};
 vm.runInNewContext(source,ctx);
 await ctx.openStudent('a');assert.equal(ctx.currentTab,'calendario');
 ctx.switchTab('vocab');assert.equal(ctx.currentTab,'vocab');
 await ctx.openStudent('b');assert.equal(ctx.currentTab,'calendario');
 ctx.switchTab('resumo');assert.equal(ctx.currentTab,'calendario');
});
test('teacher dossier no longer renders the Summary submenu and dispatches calendar',()=>{
 assert.doesNotMatch(code,/\['resumo','Resumo','dashboard'\]/);
 assert.match(code,/\['ACOMPANHAMENTO',\[\['calendario','Calendário e aulas','calendar'\]/);
 assert.match(code,/currentTab === 'calendario'\) \{\s*ccRender\(\)/);
});
