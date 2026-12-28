import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {landingPage} from './helpers/landing-routes.mjs';
const admin=readFileSync('landing/admin.html','utf8');
const index=readFileSync('landing/index.html','utf8');
const sql=readFileSync('supabase-landing-editorial-demo.sql','utf8');
const books=landingPage(index,'books');
const keys=["grammar_basic_pt","grammar_basic_en","grammar_intermediate_en","grammar_advanced_en","workbook_basic_en","workbook_intermediate_en","workbook_advanced_en"];
test('seven independent editorial upload slots map to hidden public links',()=>{
 for(const key of keys){
  assert.ok(admin.includes('"'+key+'"'));
  assert.ok(books.includes('data-editorial-demo="'+key+'"'));
  assert.ok(sql.includes("'"+key+"'"));
 }
 assert.equal((books.match(/data-editorial-demo="/g)||[]).length,7);
 assert.equal((books.match(/<p hidden data-editorial-demo-row>/g)||[]).length,7);
 assert.ok(admin.includes("renderSlots(EDITORIAL_DEMO_SLOTS)"));
 assert.ok(admin.includes("ALL_DEMO_SLOTS.some"));
});
test('public catalog only reveals valid uploaded PDFs and keeps admin-only writes',()=>{
 assert.ok(books.includes("row.file_path.startsWith(row.asset_key+'/')"));
 assert.ok(books.includes("hidden=false"));
 assert.ok(sql.includes("split_part(file_path,'/',1)=asset_key"));
 assert.ok(sql.includes("p.role='admin'"));
});
