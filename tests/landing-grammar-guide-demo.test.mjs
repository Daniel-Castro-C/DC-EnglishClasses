import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const admin=readFileSync('landing/admin.html','utf8');
import {classesPage} from './helpers/landing-routes.mjs';
const landing=classesPage(readFileSync('landing/index.html','utf8'));
const sql=readFileSync('supabase-landing-grammar-guide-demo.sql','utf8');
test('Grammar Guide uses the same admin-only upload slot and public asset bucket',()=>{
 assert.match(admin,/\['grammar_guide','Grammar Guide/);
 assert.match(admin,/DEMO_SLOTS\.map/);
 assert.match(admin,/const DEMO_BUCKET='landing-demo-materials'/);
 assert.match(admin,/if\(!admin\|\|\(!upload&&!remove\)\)return/);
 assert.match(sql,/asset_key in \([^)]*'grammar_guide'/);
 assert.match(sql,/alter policy landing_demo_materials_insert/);
 assert.match(sql,/p\.role='admin'/);
 assert.match(sql,/grammar_guide\)\/\[a-f0-9\]\{32\}/);
});
test('Grammar Guide card stays unavailable until the public PDF is loaded',()=>{
 assert.match(landing,/data-grammar-pending>Em breve/);
 assert.match(landing,/data-public-demo="grammar_guide" hidden/);
 assert.match(landing,/\['music_slides','music_report','grammar_guide'\]/);
 assert.match(landing,/row\.file_path\.startsWith\(row\.asset_key\+'\/'\)/);
 assert.match(landing,/link\.hidden=false/);
 assert.match(landing,/querySelector\('\[data-grammar-pending\]'\)\.hidden=true/);
});
