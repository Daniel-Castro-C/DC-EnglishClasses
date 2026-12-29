import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('js/student-journey.js','utf8'),ctx);const J=ctx.window.StudentJourney;
test('lesson duration is always 50 minutes per completed class and is formatted in hours and minutes',()=>{
 for(const [n,s] of [[0,'0h00m'],[1,'0h50m'],[2,'1h40m'],[38,'31h40m'],[150,'125h00m'],[null,'—']])assert.equal(J.duration(n),s);
});
test('locked Grammar Guides never render a card; each badge milestone counts exactly once',async()=>{
 const calls=[];const db={from(table){calls.push(table);return{select(_f,opts){assert.equal(opts.count,'exact');assert.equal(opts.head,true);return this},eq(k,v){if(k==='student_id'){assert.equal(v,'own');return this;}assert.equal(v,table==='word_of_day_answers'?'nao_uso':'estudado');return Promise.resolve({count:table==='word_of_day_answers'?7:3})}}}};
 const badgeThresholds=[10,30,50,100,150,200].map(threshold=>({threshold}));
 const locked=await J.load(db,'own',38,false,badgeThresholds);
 assert.equal(locked.badges,2);assert.equal(locked.saved,7);assert.doesNotMatch(J.render(locked),/Grammar Guides|Guias de Gramática/);
 assert.deepEqual(calls,['word_of_day_answers']);
 const unlocked=await J.load(db,'own',200,true,badgeThresholds);
 assert.equal(unlocked.badges,6);assert.equal(unlocked.guides,3);assert.match(J.render(unlocked),/Guias de Gramática estudados/);assert.match(J.render(unlocked,'en'),/Grammar Guides studied/);
});
test('yearly data is scoped to own published rows and grammar guides stay hidden when currently locked',async()=>{
 const calls=[];const db={from(table){assert.equal(table,'student_retrospectives');return {select(){return this},eq(k,v){calls.push([k,v]);return this},order(){return this},async limit(){return {data:[{year:2026,stats:{completed:38,grammarUnlocked:true}}]}}}}};
 const x=await J.yearly(db,'own',false);assert.deepEqual(calls,[['student_id','own'],['published',true]]);
 assert.equal(x.stats.grammarUnlocked,false);assert.doesNotMatch(J.render(x.stats,'pt',x.year),/Grammar Guides|Guias de Gramática/);
});
test('annual snapshot publishing and precise resource notification categories use admin and own-user RLS',()=>{
 const sql=fs.readFileSync('supabase-student-journey.sql','utf8');
 assert.match(sql,/student_id=\(select auth.uid\(\)\) and published/);
 assert.match(sql,/retrospective_insert[\s\S]*?with check\(public.is_admin\(\)\)/);
 assert.match(sql,/if not public.is_admin\(\) then raise exception 'Acesso negado'/);
 assert.match(sql,/coalesce\(l.calendar_status,'done'\)='done'/);
 assert.match(sql,/unnest\(array\[10,30,50,100,150,200\]\)/);
 assert.match(sql,/new.type='rep' then 'new_report' else 'new_material'/);
 assert.match(sql,/new.type='new_lesson' then return null/);
 assert.match(sql,/after insert or update of file_path,type/);
 assert.match(fs.readFileSync('js/admin-retrospective.js','utf8'),/portalConfirm\(\(publish\?'Publicar':'Retirar'\)/);
});
test('retrospective uses a separate celebratory card and keeps real dashboard unchanged',()=>{
 const example=J.previewRetrospective(false,2026);
 assert.equal(example.stats.completed,46);assert.equal(J.duration(example.stats.completed),'38h20m');
 const card=J.retrospectiveCard(example.stats,'pt',example.year);
 assert.match(card,/annual-review-card/);assert.match(card,/Sua jornada de inglês 2026/);
 assert.match(card,/38h20m/);assert.match(card,/Cada conversa leva você um passo adiante\.[\s\S]*Parabéns pela sua evolução![\s\S]*annual-review-signature-image/);assert.doesNotMatch(card,/Exemplo fictício/);
 assert.doesNotMatch(card,/student-journey-card|Grammar Guides/);
 assert.match(J.retrospectiveCard({...example.stats,grammarUnlocked:true},'en',2027),/Your English Journey 2027[\s\S]*Grammar Guides studied/);
 assert.doesNotMatch(J.retrospectiveCard(example.stats,'pt',2026),/Exemplo fictício/);
 assert.equal(J.retrospectiveCard(example.stats,'pt','<img>'),'');
 assert.match(J.render(example.stats),/student-journey-card/);
});
test('publication mounts only a launcher; opening and closing the dialogue does not write data',()=>{
 let markup='',focuses=0,open=false; const listeners={};
 const button={isConnected:true,addEventListener(type,fn){listeners[type]=fn},focus(){focuses++}};
 const dialog={querySelector(){return null},get open(){return open},addEventListener(type,fn){listeners[type]=fn},showModal(){open=true},close(){open=false;listeners.close?.()}};
 const holder={querySelector(sel){if(sel==='dialog[open]')return open?dialog:null;return sel==='dialog'?dialog:button},replaceChildren(){markup=''},set innerHTML(value){markup=value}};
 J.mountRetrospective(holder,null,'pt');assert.equal(markup,'');
 J.mountRetrospective(holder,J.previewRetrospective(false,2026),'pt');
 assert.match(markup,/Acessar sua retrospectiva 2026/);assert.match(markup,/<dialog class="annual-review-dialog"/);assert.equal(open,false);
 listeners.click();assert.equal(open,true);dialog.close();assert.equal(open,false);assert.equal(focuses,1);
 listeners.click();J.mountRetrospective(holder,null,'pt');assert.equal(open,false);assert.equal(markup,'');
});
test('simulated publication is confined to teacher test mode and production reads published snapshots',()=>{
 const home=fs.readFileSync('home.html','utf8');
 assert.match(home,/if\(isTestStudentProfile\(profile\)\)\{[\s\S]*?if\(window\.__dcTeacherTestMode&&button\)/);
 assert.match(home,/StudentJourney\.previewRetrospective\(grammarUnlocked\):null,getLang\(\),sb/);
 assert.match(home,/\}else\{\s*StudentJourney\.yearly\(sb,profile\.id,grammarUnlocked\)/);
 assert.match(home,/StudentJourney\.mountRetrospective\(retrospectiveHolder,result,getLang\(\),sb,profile\.full_name\)/);
 assert.match(fs.readFileSync('js/admin-retrospective.js','utf8'),/StudentJourney\.retrospectiveCard\(preview\.data,'pt',year,student\.full_name\)/);
});

test('the authenticated private welcome signature is reused for the annual card, with no public file',async()=>{
 const requests=[];const image={isConnected:true,hidden:true,getAttribute(){return this.src||null},removeAttribute(){delete this.src}};
 const fallback={hidden:false};const ctx={window:{},URL:{createObjectURL:()=> 'blob:author-signature'}};
 vm.runInNewContext(fs.readFileSync('js/student-journey.js','utf8'),ctx);
 const J=ctx.window.StudentJourney;
 const holder={querySelector:sel=>sel==='.annual-review-signature-image'?image:fallback};
 const db={storage:{from(bucket){requests.push(bucket);return{async download(path){requests.push(path);return {data:{}}}}}}};
 await J.loadRetrospectiveSignature(holder,db);
 assert.deepEqual(requests,['welcome-assets','signature.png']);
 assert.equal(image.src,'blob:author-signature');image.onload();assert.equal(image.hidden,false);assert.equal(fallback.hidden,true);
 image.onerror();assert.equal(image.hidden,true);assert.equal(fallback.hidden,false);
});
