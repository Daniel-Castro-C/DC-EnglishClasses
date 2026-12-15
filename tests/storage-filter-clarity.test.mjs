import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source=readFileSync('js/admin-year-end.js','utf8');
const ctx=vm.createContext({window:{}});
vm.runInContext(source,ctx);
const matches=ctx.window.PortalYearEnd.storageScopeMatches;
const fixtures=[
 {id:'active',links:[{archived_year:null}],eligible:true,pending:false},
 {id:'archived',links:[{archived_year:2025}],eligible:true,pending:false},
 {id:'mixed',links:[{archived_year:2025},{archived_year:null}],eligible:true,pending:false},
 {id:'protected-lesson',links:[{archived_year:null}],eligible:false,pending:false},
 {id:'orphan',links:[],eligible:true,pending:false},
 {id:'communication',links:[],eligible:false,pending:false},
 {id:'guide',links:[],eligible:false,pending:false},
 {id:'pending',links:[],eligible:true,pending:true}
];
const ids=scope=>fixtures.filter(f=>matches(f,scope)).map(f=>f.id);
test('realized lessons include active and consolidated lesson links without changing eligibility',()=>{
 assert.deepEqual(ids('realized'),['active','archived','mixed','protected-lesson']);
 assert.deepEqual(ids('archived'),['archived']);
 assert.deepEqual(ids('eligible'),['active','archived','mixed','orphan']);
});
test('unused, unlinked and protected other modules remain distinct; pending cleanup is not protected',()=>{
 assert.deepEqual(ids('orphan'),['orphan']);
 assert.deepEqual(ids('no-lessons'),['orphan','communication','guide','pending']);
 assert.deepEqual(ids('protected-other'),['communication','guide']);
 assert.equal(ids('').length,fixtures.length);
 assert.deepEqual(ids('invalid'),[]);
});
test('new labels and contextual guidance preserve year-end shortcut and deletion guards',()=>{
 for(const label of ['Todos os arquivos','Disponíveis para exclusão','De aulas realizadas','Sem uso no portal','Sem vínculo com aulas','Arquivos protegidos de outros módulos'])assert.ok(source.includes(label));
 assert.match(source,/aria-describedby="ye-scope-help"/);
 assert.match(source,/storage\('archived'\)/);
 assert.match(source,/filters.scope==='archived'\?\[\.\.\.scopeLabels/);
 assert.match(source,/rows.filter\(selectable\)/);
 assert.match(source,/selected.has\(f.id\)&&selectable\(f\)/);
 assert.match(source,/portal_admin_prepare_cleanup/);
});
