import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('js/admin.js','utf8');
const html={innerHTML:''};
function fixture(){
 const nav={innerHTML:'',querySelector:()=>null},badge={innerHTML:''};
 const c=vm.createContext({console,setTimeout,clearTimeout,escapeHtml:String,materialTypeLabel:s=>s,crmIcon:()=>'',requireSession:async()=>null,document:{getElementById:()=>nav,querySelector:()=>badge}});
 vm.runInContext(source,c);
 return {c,nav,badge,run:s=>vm.runInContext(s,c)};
}
test('teacher nav has exactly four groups in requested order and a single text correction entry',()=>{
 const {run,nav}=fixture();run('renderNav()');
 const labels=[...nav.innerHTML.matchAll(/class="nav-label">([^<]+)|class="nav-item-label">([^<]+)/g)].map(m=>m[1]||m[2]);
 assert.deepEqual(labels,['GESTÃO','Visão Geral','Alunos','Turmas','Agenda','Comunicados','PEDAGÓGICO','Guias de Gramática','Pergunte ao Daniel','Textos para Correção','Banco de Aulas e Materiais','FERRAMENTAS','Modo de Aluno de Teste','Perfil de Teste','Atividades Recentes','Gerenciamento de Armazenamento','Encerramento do Ano Letivo','Diagnóstico Técnico','Identidade Visual','LANDING PAGE','Site','Administração']);
 assert.equal((nav.innerHTML.match(/onclick="openTextosModule\(\)"/g)||[]).length,1);
 assert.doesNotMatch(readFileSync('js/textos-module.js','utf8'),/MutationObserver|anchor\.after/);
});
test('correction count survives rendering; test profile is highlighted separately',()=>{
 const {run,nav,badge}=fixture();
 run('setAdminTextPendingTotal(3);currentView="textos";renderNav()');
 assert.match(badge.innerHTML,/3/);assert.match(nav.innerHTML,/class="nav-item crm-nav active" onclick="openTextosModule\(\)"/);assert.match(nav.innerHTML,/data-crm-nav-texts/);
 run('currentStudent={is_test_profile:true};currentView="student";renderNav()');
 assert.match(nav.innerHTML,/class="nav-item crm-nav active" onclick="openStudent\(teacherTestProfile.id\)"/);
 assert.doesNotMatch(nav.innerHTML,/class="nav-item crm-nav active" onclick="ccRoster/);
});
test('configuration grouping survives navigation and keeps tools outside the disclosure',()=>{
 const {run,nav}=fixture();
 for(const view of ['atividades','student','storage','home']){
  run('currentView='+JSON.stringify(view)+';renderNav()');
  const group=nav.innerHTML.match(/<details class="dc-imp-config"[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(group);assert.match(group[1],/Gerenciamento de Armazenamento/);
  assert.doesNotMatch(group[1],/Perfil de Teste|Atividades Recentes/);
  assert.equal((nav.innerHTML.match(/<details class="dc-imp-config"/g)||[]).length,1);
 }
});
function mockClient({failStorage=false,slow=false}={}){
 const calls=[];
 return {calls,client:{auth:{getUser:async()=>({data:{user:{id:'private'}}})},from(table){calls.push(table);return {select(cols,opts){assert.equal(cols,'id');assert.equal(opts.head,true);return this},limit(){return Promise.resolve({data:[]})}}},storage:{from(bucket){assert.equal(bucket,'materiais');return {list:()=>slow?new Promise(()=>{}):Promise.resolve(failStorage?{error:Error('private error')}:{data:[]})}}},rpc:async name=>{assert.equal(name,'portal_diagnostic_summary');return {data:[]}}}};
}
test('manual diagnostics use read-only checks; each result is coarse and independent',async()=>{
 const {c,run}=fixture();const {client,calls}=mockClient({failStorage:true});c.client=client;
 const rows=await run('crmManualDiagnosticChecks(client,"materiais",()=>true,100)');
 assert.equal(rows.length,5);assert.equal(rows.filter(r=>r.ok).length,4);
 assert.equal(rows.find(r=>r.label==='Armazenamento de materiais').ok,false);
 assert.deepEqual(calls,['profiles','lessons','resources','grammar_materials','text_submissions']);assert.doesNotMatch(JSON.stringify(rows),/private/);
});
test('manual diagnostics time out a stalled service and independently detect missing modules',async()=>{
 const {c,run}=fixture();c.client=mockClient({slow:true}).client;
 const rows=await run('crmManualDiagnosticChecks(client,"materiais",()=>false,5)');
 assert.equal(rows.filter(r=>r.ok).length,3);assert.equal(rows[2].ok,false);assert.equal(rows[4].ok,false);
});
