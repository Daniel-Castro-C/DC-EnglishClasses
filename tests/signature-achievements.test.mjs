import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const setup=()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
 const ctx=vm.createContext({window:{},document:{body:{dataset:{portalIdentity:'2027'}}},localStorage:storage,sessionStorage:storage,console});
 vm.runInContext(read('js/achievements-2027.js'),ctx);
 return {A:ctx.window.PortalAchievements,ctx,values};
};
test('Signature catalogue contains the 29 exact ids, 23 automatic and six special awards',()=>{
 const {A}=setup();
 assert.equal(A.catalog.length,29);assert.equal(new Set(A.catalog.map(b=>b.id)).size,29);
 assert.equal(A.catalog.filter(b=>b.threshold===null).length,6);
 assert.equal(A.catalog.filter(b=>b.threshold!==null).length,23);
 assert.deepEqual(Array.from(A.catalog.filter(b=>b.metric==='completed_classes'),b=>b.threshold),[1,10,30,50,75,100,150,200,300,500]);
 const sql=read('supabase-signature-2027-achievements.sql');
 for(const b of A.catalog){
  assert.equal(b.file,'badges/signature-2027/'+b.id+'.png');
  assert.ok(sql.includes("'"+b.id+"'"),b.id);
  if(b.threshold!==null)assert.ok(sql.includes("('"+b.id+"','"+b.metric+"',"+b.threshold+")"),b.id+' criterion');
 }
});
test('each automatic threshold is inclusive and missing data is not completion',()=>{
 const {A}=setup();
 for(const b of A.catalog.filter(b=>b.threshold!==null)){
  const below=A.simulation(0,{[b.metric]:b.threshold-1});
  assert.equal(below.awards.some(a=>a.badge_id===b.id),false,b.id);
  assert.equal(A.simulation(0,{[b.metric]:b.threshold}).awards.some(a=>a.badge_id===b.id),true,b.id);
 }
 assert.equal(A.simulation(0,{}).awards.length,0);
 assert.equal(A.simulation(500,{completed_grammar_guides:50,completed_interactive_exercises:50,submitted_texts:15,revised_texts_after_feedback:1,consecutive_attended_classes:25,completed_membership_years:2}).awards.length,23);
});
test('guest and teacher test never call private award tables; simulated grants and exercise references are isolated',async()=>{
 const {A}=setup();const db={rpc(){throw Error('Unexpected RPC')},from(){throw Error('Unexpected write')}};
 assert.equal((await A.load(db,'guest',{visitor:true,classes:1})).awards.length,1);
 await A.grant(db,'teacher','special-achievements-finding-your-voice',{test:true});
 await A.verifyExercise(db,'teacher','unique-1','Practice',{test:true});
 await assert.rejects(A.verifyExercise(db,'teacher','unique-1','Duplicate',{test:true}));
 const data=await A.load(db,'teacher',{test:true,classes:10});
 assert.ok(data.awards.some(a=>a.badge_id==='special-achievements-finding-your-voice'));
 assert.equal(data.metrics.completed_interactive_exercises,1);assert.equal(A.pending(data,'teacher'),null);
 assert.equal((await A.load(db,'other',{test:true})).awards.some(a=>a.source==='teacher'),false);
});
test('real reads use authorized RPC and refuse forged special grants from automatic catalogue',async()=>{
 const {A}=setup();const calls=[];
 const db={rpc:async(name,args)=>{calls.push([name,args.p_student]);return {data:{metrics:{completed_classes:1},awards:[{badge_id:'learning-journey-001',source:'automatic'},{badge_id:'unknown'}]}}},from(name){return {async insert(row){calls.push([name,row.badge_id||row.exercise_key]);return {error:null}}}}};
 const data=await A.load(db,'student');assert.equal(data.awards.length,1);
 await assert.rejects(A.grant(db,'student','learning-journey-010'));
 await A.grant(db,'student','special-achievements-beyond-borders');
 await A.verifyExercise(db,'student','ex-1','Interactive exercise');
 assert.deepEqual(calls,[['portal_sync_achievements','student'],['student_badge_awards','special-achievements-beyond-borders'],['student_exercise_completions','ex-1']]);
});
test('celebration acknowledges the current batch only after dismissal and preserves old milestones',()=>{
 const {A,values}=setup();const data={...A.simulation(30),simulated:false};
 values.set('dc_badge_celebrated_v1_own','30');
 assert.equal(A.pending(data,'own').catalogId,'learning-journey-001');
 A.acknowledge(data,'own');assert.equal(A.pending(data,'own'),null);
 assert.ok(A.pending(data,'other'));
 const next={...data,awards:[...data.awards,{badge_id:'special-achievements-beyond-borders',awarded_at:'2026-03-01',source:'teacher'}]};
 assert.equal(A.pending(next,'own').catalogId,'special-achievements-beyond-borders');
});
test('five compact categories expose the entire collection, progress and localized labels',()=>{
 const {A}=setup();const data=A.simulation(10);
 const html=A.render(data,'pt');assert.equal((html.match(/data-badge-id=/g)||[]).length,29);
 assert.equal((html.match(/<details class="signature-badge-category"/g)||[]).length,5);
 assert.match(html,/2 \/ 29 conquistas obtidas/);assert.equal((html.match(/class="signature-badge-column"/g)||[]).length,5);
 for(const preview of html.matchAll(/class="signature-badge-grid signature-badge-preview">([\s\S]*?)<details class="signature-badge-category"/g))assert.equal((preview[1].match(/data-badge-id=/g)||[]).length,2);
 assert.match(html,/Expandir ou recolher/);assert.doesNotMatch(html,/signature-featured-row/);
 assert.match(A.render(data,'en'),/2 \/ 29 achievements earned/);assert.match(html,/signature-badge-missing/);
 assert.match(read('js/recursos.js'),/revision_of:revisionOf/);
 assert.match(read('js/admin.js'),/PortalAchievements\.grant/);
});

test('mobile achievement wall cycles from collapsed to preview to all and back',()=>{
 const {A}=setup(),details=Array.from({length:5},()=>({open:false})),mark={textContent:'+'};
 const wall={dataset:{},querySelectorAll:()=>details,querySelector:()=>button};
 const button={closest:()=>wall,setAttribute(k,v){this[k]=v},querySelector:()=>mark,focus(){this.focused=true}};
 const html=A.render(A.simulation(10),'pt');
 assert.match(html,/signature-mobile-toggle" aria-expanded="false"/);
 assert.match(html,/Ver todas/);assert.match(html,/Recolher/);
 assert.match(A.render(A.simulation(10),'en'),/Show all/);
 assert.doesNotMatch(A.render(A.simulation(10),'pt',{title:false}),/signature-mobile-toggle/);
 A.mobileToggle(button);assert.equal(wall.dataset.mobileStage,'preview');assert.ok(details.every(d=>!d.open));
 A.mobileToggle(button);assert.equal(wall.dataset.mobileStage,'all');assert.ok(details.every(d=>d.open));
 A.mobileCollapse(button);assert.equal(wall.dataset.mobileStage,undefined);assert.ok(details.every(d=>!d.open));assert.equal(button['aria-expanded'],'false');assert.equal(button.focused,true);
 assert.match(read('achievements-2027.css'),/@media\(max-width:600px\)\{\s*body:not\(\.admin-crm\)/);
});
