import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const api=createRequire(import.meta.url)('../js/lesson-topics.js');
test('three scheduling modes persist distinctly',()=>{
 for(const when of ['none','next','specific']){
  const row=api.payload('student',{topic:' Travel ',when,date:'2026-12-15'});
  assert.equal(row.topic,'Travel');assert.equal(row.date_preference,when);
  assert.equal(row.requested_date,when==='specific'?'2026-12-15':null);
  assert.equal('status' in row,false);
 }
});
test('support-only suggestions and files remain possible',()=>{
 assert.equal(api.payload('student',{when:'next',filePath:'student/requests/a.pdf',fileName:'a.pdf'}).topic,null);
 assert.equal(api.payload('student',{when:'none',link:'https://example.com'}).external_link,'https://example.com');
 assert.throws(()=>api.payload('student',{when:'none'}));
 assert.throws(()=>api.payload('student',{topic:'x',when:'specific',date:'2026-02-30'}));
});
test('date display is locale-safe and old dates survive',()=>{
 assert.equal(api.dateLabel({date_preference:'next'},'pt'),'Próxima aula');
 assert.equal(api.dateLabel({requested_date:'2026-12-15'},'pt'),'15/12/2026');
 assert.equal(api.dateLabel({requested_date:'2026-12-15'},'en'),'12/15/2026');
});
test('history includes safe material text and teacher controls only for teacher',()=>{
 const rows=[{id:'1',source:'material',topic:'Travel',status:'pending',date_preference:'next',file_path:'a',file_name:'<file>',notes:'<script>'}];
 const student=api.rowsMarkup(rows,'pt');assert.match(student,/Próxima aula/);assert.match(student,/&lt;file&gt;/);assert.doesNotMatch(student,/<select|data-delete-index/);
 assert.match(api.rowsMarkup(rows,'pt',true),/data-download-index/);
});
