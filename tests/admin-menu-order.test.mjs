import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('Comunicados belongs to Gestão immediately after Agenda and keeps its action',()=>{
 const source=fs.readFileSync('js/admin.js','utf8');
 const match=source.match(/function renderNav\(\)\{\s*const groups=(\[[\s\S]*?\n \]);/);
 assert.ok(match,'admin menu groups found');
 const groups=vm.runInNewContext(match[1]);
 const management=groups.find(g=>g[0]==='GESTÃO')[1];
 const agenda=management.findIndex(item=>item[0]==='agenda');
 assert.ok(agenda>=0);
 assert.equal(management[agenda+1][0],'comunicados');
 assert.equal(management[agenda+1][3],'openComunicados()');
 assert.equal(groups.flatMap(g=>g[1]).filter(item=>item[0]==='comunicados').length,1);
});
