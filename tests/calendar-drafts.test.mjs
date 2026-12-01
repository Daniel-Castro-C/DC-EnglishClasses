import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const code=readFileSync('js/admin-calendar-test.js','utf8')+'\n'+readFileSync('js/admin-turmas-preview.js','utf8');
function setup({group=false}={}){
 const c=vm.createContext({console,window:{addEventListener(){}},document:{getElementById(){return null}},escapeHtml:v=>String(v),portalAlert(){},portalConfirm:()=>true,formatDate:d=>d,students:[{id:'s1',full_name:'One',lesson_weekday:1,lesson_time:'18:00'},{id:'s2',full_name:'Two',lesson_weekday:1,lesson_time:'18:00'}],currentLessons:[],currentLessonsReady:true,currentView:group?'turmas':'student',currentTab:'calendario',localStorage:{getItem(){return null},setItem(){}},currentStudent:null,crmRegisteredDates:new Set(),adminToday:()=>({date:'2026-11-23'})});
 vm.runInContext(code,c);
 vm.runInContext(`
 currentStudent=students[0];
 ccCloudReady=true;
 for(const s of students) ccCloud.set(s.id,{revision:2,payload:{start:'2026-11-01',weekdays:'1',time:'18:00',events:{}}});
 if(currentView==='turmas'){tgSelected={id:'g1',name:'Dupla',members:['s1','s2'],start:'2026-11-01',days:'1',time:'18:00',calendarLessons:[]};tgGroups=[tgSelected];}
 var ctx=ccContext(),draft=ccDraft(ctx);
 `,c);
 return {run:s=>vm.runInContext(s,c),ctx:c};
}
for(const group of [false,true]){
 const title=group?'group':'individual';
 test(title+': recurring deletion is persistent in the draft and never deletes another date',()=>{
  const {run}=setup({group});
  run("ccDeleteDate(ctx,draft,'2026-11-23')");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'');
  assert.equal(run("ccDateState(ctx,draft,'2026-11-30').status"),'planned');
  assert.equal(run("Boolean(ccRead('s1').events['2026-11-23'])"),false);
  assert.equal(run("draft.payloads.s1.events['2026-11-23'].skip"),true);
  if(group)assert.equal(run("draft.payloads.s2.events['2026-11-23'].group_id"),'g1');
 });
 test(title+': rescheduling keeps original and target linked, supports moving the new date',()=>{
  const {run}=setup({group});
  run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','Obs')");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'rescheduled');
  assert.equal(run("draft.payloads.s1.events['2026-11-23'].rescheduled_to"),'2026-11-24');
  assert.equal(run("draft.payloads.s1.events['2026-11-24'].rescheduled_from"),'2026-11-23');
  assert.equal(run("draft.payloads.s1.events['2026-11-24'].original"),undefined);
  run("ccReschedule(ctx,draft,'2026-11-24','2026-11-25','19:00','Obs')");
  assert.equal(run("draft.payloads.s1.events['2026-11-23'].rescheduled_to"),'2026-11-25');
  assert.equal(run("draft.payloads.s1.events['2026-11-24']"),undefined);
  assert.equal(run("ccDateState(ctx,draft,'2026-11-25').status"),'planned');
  if(group)assert.equal(run("draft.payloads.s2.events['2026-11-25'].rescheduled_from"),'2026-11-23');
  run("ccDeleteDate(ctx,draft,'2026-11-25')");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'planned');
  assert.equal(run("draft.payloads.s1.events['2026-11-25']"),undefined);
 });
 test(title+': destination collision and published lesson protection are atomic',()=>{
  const {run}=setup({group});
  assert.throws(()=>run("ccReschedule(ctx,draft,'2026-11-23','2026-11-30','18:00','')"),/Já existe/);
  run("ctx.lessons.push({student_id:'s1',lesson_date:'2026-11-24',group_id:'g1'})");
  assert.throws(()=>run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','')"),/aula cadastrada/);
  assert.throws(()=>run("ccDeleteDate(ctx,draft,'2026-11-24')"),/aula cadastrada/);
  assert.equal(run("Object.keys(draft.payloads.s1.events).length"),0);
  if(group)assert.equal(run("Object.keys(draft.payloads.s2.events).length"),0);
 });
}
test('group attendance preserves the collective absence rule',()=>{
 const {run}=setup({group:true});
 assert.equal(run("tgNormalizeAttendance(['s1','s2'],{s1:'owed',s2:'done'}).s1"),'absent');
 assert.equal(run("tgNormalizeAttendance(['s1','s2'],{s1:'absent',s2:'absent'}).s1"),'owed');
 run("draft.payloads.s1.events['2026-11-23']={group_id:'g1',status:'absent'};draft.payloads.s2.events['2026-11-23']={group_id:'g1',status:'done'}");
 assert.throws(()=>run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','')"),/Apenas aulas agendadas/);
});
test('group schedule changes project to members while preserving prior dates',()=>{
 const {run}=setup({group:true});
 run("ccGroupProjection(draft,{...draft.schedule,changes:[{from:'2026-12-01',weekdays:'3',time:'19:00'}]})");
 assert.equal(run("ccSchedule(draft.payloads.s1,'2026-11-23').weekdays"),'1');
 assert.equal(run("ccSchedule(draft.payloads.s2,'2026-12-02').weekdays"),'3');
 run("ccGroupProjection(draft,{...draft.schedule,changes:[]})");
 assert.equal(run("ccSchedule(draft.payloads.s1,'2026-12-02').weekdays"),'1');
});
test('group dates are protected against the individual editor',()=>{
 const {run}=setup();
 run("tgGroups=[{id:'g1',members:['s1','s2'],start:'2026-11-01',days:'1',time:'18:00'}]");
 assert.throws(()=>run("ccDeleteDate(ctx,draft,'2026-11-23')"),/calendário da turma/);
});
test('agenda omits original rescheduled date and shows new date only after confirmation',()=>{
 const {run}=setup();
 run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','');");
 assert.equal(run("ccAgenda({date:'2026-11-23'}).some(s=>s.id==='s1')"),true);
 run("ccCloud.set('s1',{revision:3,payload:draft.payloads.s1})");
 assert.equal(run("ccAgenda({date:'2026-11-23'}).some(s=>s.id==='s1')"),false);
 assert.match(run("ccAgenda({date:'2026-11-24'}).find(s=>s.id==='s1').ccType"),/Reagendamento/);
});
test('saving individual updates all edited dates in one RPC and respects revision',async()=>{
 const {run,ctx}=setup();
 ctx.calls=[];ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','');ccDeleteDate(ctx,draft,'2026-11-30');ccMarkDirty(ctx,draft);ccRender=()=>{}");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'save_admin_calendar');
 assert.equal(ctx.calls[0].args.p_revision,2);
 assert.equal(ctx.calls[0].args.p_payload.events['2026-11-30'].skip,true);
 assert.equal(ctx.calls[0].args.p_payload.events['2026-11-23'].status,'rescheduled');
});
test('saving group sends all dates and both revisions in a single transactional RPC',async()=>{
 const {run,ctx}=setup({group:true});
 ctx.calls=[];ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {}}};
 run("ccReschedule(ctx,draft,'2026-11-23','2026-11-24','18:00','');ccDeleteDate(ctx,draft,'2026-11-30');ccMarkDirty(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{}");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'portal_group_calendar_save');
 assert.equal(ctx.calls[0].args.p_schedule.calendar_events['2026-11-23'].status,'rescheduled');
 assert.equal(ctx.calls[0].args.p_schedule.calendar_events['2026-11-30'].skip,true);
 for(const change of ctx.calls[0].args.p_changes){
  assert.equal(change.revision,2);
  assert.equal(change.payload.events['2026-11-30'].skip,true);
  assert.equal(change.payload.events['2026-11-24'].group_id,'g1');
 }
});
test('failed save retains drafts and denies stale revisions',async()=>{
 const {run,ctx}=setup();
 let attempts=0;
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(){attempts++;return {error:new Error('conflict')}}};
 run("ccDeleteDate(ctx,draft,'2026-11-23');ccMarkDirty(ctx,draft)");
 await run("ccSaveAll()");
 assert.equal(attempts,1);
 assert.equal(run("ccDrafts.get(ctx.key).dirty"),true);
 run("ccCloud.set('s1',{revision:99,payload:{events:{}}})");
 await run("ccSaveAll()");
 assert.equal(attempts,1);
});

test('both calendars render the same monthly grid and date editor',()=>{
 for(const group of [false,true]){
  const {run,ctx}=setup({group});
  const elements=new Map();
  const elem=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',value:'',textContent:'',querySelector:q=>elem(q.slice(1))});return elements.get(id)};
  ctx.document={getElementById:elem,querySelectorAll:()=>[]};
  run("ccDate=new Date('2026-11-01T12:00:00');draft.date=ccDate;draft.selected='2026-11-23';ccActiveKey='';"+(group?"tgCalendar()":"ccRender()"));
  assert.match(elem(group?'tg-body':'tab-content').innerHTML,/Salvar calendário/);
  assert.match(elem('cc-grid').innerHTML,/Agendada/);
  assert.match(elem('cc-edit').innerHTML,/Reagendar para\.\.\./);
  assert.match(elem('cc-edit').innerHTML,/Excluir registro de aula/);
  if(group)assert.match(elem('cc-edit').innerHTML,/Frequência individual/);
 }
});
test('deleting manual and habitual records does not change other dates',()=>{
 const {run}=setup();
 run("draft.payloads.s1.events['2026-11-24']={status:'done'};ccDeleteDate(ctx,draft,'2026-11-24')");
 assert.equal(run("draft.payloads.s1.events['2026-11-24']"),undefined);
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'planned');
});
test('saving refuses dates published since draft was created',async()=>{
 const {run,ctx}=setup({group:true});let writes=0;
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[{student_id:'s2',lesson_date:'2026-11-23'}]}}}),async rpc(){writes++;return {}}};
 run("ccDeleteDate(ctx,draft,'2026-11-23');ccMarkDirty(ctx,draft)");
 await run("ccSaveAll()");
 assert.equal(writes,0);
 assert.equal(run("ccDrafts.get(ctx.key).dirty"),true);
});

test('published lesson details include number and topic in both calendars',()=>{
 for(const group of [false,true]){
  const {run,ctx}=setup({group});const el={innerHTML:''};
  ctx.document={getElementById:()=>el,querySelectorAll:()=>[]};
  const lesson={student_id:'s1',lesson_date:'2026-11-24',title:'Class #23',topic:'Managing different personalities'};
  ctx.fixture=group?[{...lesson,group_id:'g1'},{...lesson,student_id:'s2',group_id:'g1'}]:[lesson];
  run((group?'tgSelected.calendarLessons=fixture;':'currentLessons=fixture;')+"ccSelected='2026-11-24';ccEditor()");
  assert.match(el.innerHTML,/Aula cadastrada: Class #23/);
  assert.match(el.innerHTML,/<strong>Tema:<\/strong> Managing different personalities/);
  assert.equal((el.innerHTML.match(/Class #23/g)||[]).length,1);
  assert.match(el.innerHTML,/Aulas cadastradas são protegidas/);
 }
});
test('individual calendar shows registered topic even when the lesson belongs to a group',()=>{
 const {run,ctx}=setup();const el={innerHTML:''};ctx.document={getElementById:()=>el,querySelectorAll:()=>[]};
 run("tgGroups=[{id:'g1',name:'Turma',members:['s1','s2'],start:'2026-11-01',days:'1',time:'18:00'}];currentLessons=[{student_id:'s1',group_id:'g1',lesson_date:'2026-11-23',title:'Class #23',topic:'Teamwork'}];ccSelected='2026-11-23';ccEditor()");
 assert.match(el.innerHTML,/<strong>Tema:<\/strong> Teamwork/);
 assert.match(el.innerHTML,/Abrir calendário da turma/);
});
test('published topics are escaped and missing topic is clearly indicated',()=>{
 const {run,ctx}=setup();
 ctx.escapeHtml=v=>String(v).replace(/</g,'&lt;').replace(/>/g,'&gt;');
 run("ctx.lessons.push({student_id:'s1',lesson_date:'2026-11-24',title:'Class #23',topic:'<script>'},{student_id:'s1',lesson_date:'2026-11-24',title:'Class #24',topic:null})");
 const html=run("ccPublishedDetails(ctx,'2026-11-24')");
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(html,/Não cadastrado/);
});
test('group is the source for shared dates, individual absence never changes a colleague',()=>{
 const {run}=setup({group:true});
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'19:30','Conversation','');tgSelected.calendar_events=draft.schedule.events;for(const id of tgSelected.members)ccCloud.set(id,{revision:3,payload:draft.payloads[id]})");
 assert.equal(run("tgSelected.calendar_events['2026-11-23'].status"),'done');
 assert.equal(run("ccData(students[1]).events['2026-11-23'].time"),'19:30');
 assert.equal(run("ccData(students[1]).events['2026-11-23'].notes"),'Conversation');
 run("currentView='student';currentStudent=students[0];ctx=ccContext();draft=ccDraft(ctx);ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent');ccCloud.set('s1',{revision:4,payload:draft.payloads.s1})");
 assert.equal(run("ccData(students[0]).events['2026-11-23'].status"),'absent');
 assert.equal(run("ccData(students[1]).events['2026-11-23'].status"),'done');
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),false);
 run("currentStudent=students[1];ctx=ccContext();draft=ccDraft(ctx);ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent');ccCloud.set('s2',{revision:4,payload:draft.payloads.s2})");
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),true);
 assert.equal(run("ccData(students[0]).events['2026-11-23'].status"),'owed');
 assert.equal(run("ccData(students[1]).events['2026-11-23'].status"),'owed');
 run("ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'inherit');ccCloud.set('s2',{revision:5,payload:draft.payloads.s2})");
 assert.equal(run("ccData(students[0]).events['2026-11-23'].status"),'absent');
 assert.equal(run("ccData(students[1]).events['2026-11-23'].status"),'done');
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),false);
});
test('shared edits retain attendance exceptions and cancellation supersedes them',()=>{
 const {run}=setup({group:true});
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','done',{s1:'absent',s2:'inherit'},'18:00','','',true);ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'20:00','Updated','')");
 assert.equal(run("draft.schedule.events['2026-11-23'].time"),'20:00');
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].status"),'absent');
 assert.equal(run("draft.payloads.s2.events['2026-11-23'].status"),'done');
 run("ccStageGroupDate(ctx,draft,'2026-11-23','holiday',{},'20:00','','')");
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].status"),'holiday');
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].attendance_override"),undefined);
 assert.equal(run("draft.payloads.s2.events['2026-11-23'].status"),'holiday');
});
test('an individual absence on a habitual class is editable and does not infer collective absence',()=>{
 const {run,ctx}=setup({group:true});const elements=new Map();
 ctx.document={getElementById:id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',value:''});return elements.get(id);},querySelectorAll:()=>[]};
 run("currentView='student';ctx=ccContext();draft=ccDraft(ctx);ccSelected='2026-11-23';ccEditor()");
 assert.match(elements.get('cc-edit').innerHTML,/Frequência deste aluno/);
 run("ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent');ccCloud.set('s1',{revision:3,payload:draft.payloads.s1});currentView='turmas';ctx=ccContext();draft=ccDraft(ctx)");
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'planned');
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').rows[0].status"),'absent');
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').rows[1].status"),'planned');
});
test('published colleague does not block recording individual absence; published own lesson remains protected',()=>{
 const {run}=setup({group:true});
 run("tgSelected.calendarLessons=[{group_id:'g1',student_id:'s2',lesson_date:'2026-11-23'}];currentView='student';ctx=ccContext();draft=ccDraft(ctx);ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent');ccCloud.set('s1',{revision:3,payload:draft.payloads.s1})");
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),false);
 run("currentStudent=students[1];currentLessons=tgSelected.calendarLessons;ctx=ccContext();draft=ccDraft(ctx)");
 assert.throws(()=>run("ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent')"),/materiais cadastrados/);
});

test('group details deduplicate legacy per-student lessons without group_id while preserving distinct lessons',()=>{
 const {run}=setup({group:true});
 run(`ctx.lessons.push(
  {student_id:'s1',lesson_date:'2026-11-05',title:'Class #39',topic:'Movie Critics'},
  {student_id:'s2',lesson_date:'2026-11-05',group_id:null,title:' Class #39 ',topic:'Movie Critics '},
  {student_id:'s2',lesson_date:'2026-11-05',group_id:'g1',title:'Class #39',topic:'Movie Critics'},
  {student_id:'s2',lesson_date:'2026-11-05',title:'Class #40',topic:'Teamwork'},
  {student_id:'s2',lesson_date:'2026-11-12',title:'Class #41',topic:'Food'}
 )`);
 const html=run("ccPublishedDetails(ctx,'2026-11-05')");
 assert.equal((html.match(/Class #39/g)||[]).length,1);
 assert.equal((html.match(/Movie Critics/g)||[]).length,1);
 assert.match(html,/Class #40/);
 assert.match(html,/Teamwork/);
 assert.doesNotMatch(html,/Class #41/);
});
test('individual details are not grouped or deduplicated',()=>{
 const {run}=setup();
 run(`ctx.lessons.push({student_id:'s1',lesson_date:'2026-11-05',title:'Class #39',topic:'Movie Critics'},{student_id:'s1',lesson_date:'2026-11-05',title:'Class #39',topic:'Movie Critics'})`);
 assert.equal((run("ccPublishedDetails(ctx,'2026-11-05')").match(/Class #39/g)||[]).length,2);
});
test('month navigation updates only grid, reserves six weeks and preserves draft in both calendars',()=>{
 for(const group of [false,true]){
  const {run,ctx}=setup({group});
  const nodes=new Map();
  const elem=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',value:''});return nodes.get(id)};
  ctx.document={getElementById:elem,querySelectorAll:()=>[]};
  run("ccFinishInput=()=>true;ccRender=()=>{throw Error('month navigation must not remount calendar')};ccDate=new Date(2026,6,1);draft.date=ccDate;draft.dirty=true;ccSelected='2026-07-06';draft.selected=ccSelected;ccRefreshGrid()");
  elem('cc-edit').innerHTML='previous selection';
  const grid=elem('cc-grid');
  const month=elem('cc-month');
  for(const [direction,label,dayCount] of [[1,'agosto de 2026',31],[-1,'julho de 2026',31],[-1,'junho de 2026',30]]){
   run("ccMove("+direction+")");
   assert.equal(month.textContent,label);
   assert.equal((grid.innerHTML.match(/class="btn-ghost cc-day/g)||[]).length,dayCount);
   assert.equal((grid.innerHTML.match(/class="cc-empty-day"/g)||[]).length,42-dayCount);
   assert.equal(elem('cc-edit').innerHTML,'');
   assert.equal(run("draft.dirty"),true);
   assert.equal(run("draft.selected"),'');
  }
 }
});

const lessonCode=readFileSync('js/admin-calendar-lessons.js','utf8');
function setupUnified(group=false){
 const {run,ctx}=setup({group});vm.runInContext(lessonCode,ctx);return {run,ctx};
}
test('unified calendar suggests chronological title and next habitual date',()=>{
 const {run}=setupUnified();
 run("ctx.lessons.push({id:'a',student_id:'s1',lesson_date:'2026-11-09',title:'Class #1'},{id:'b',student_id:'s1',lesson_date:'2026-11-23',title:'Class #2'})");
 assert.equal(run("ccLessonNumber(ctx,'2026-11-16')"),'Class #2');
 assert.equal(run("ccNextLessonDate(ctx,draft)"),'2026-11-30');
 run("draft.payloads.s1.events['2026-11-30']={skip:true}");
 assert.equal(run("ccNextLessonDate(ctx,draft)"),'2026-12-07');
 run("ccLessonMap(ctx).set('2026-11-16',{date:'2026-11-16',automatic:true,files:[]})");
 assert.equal(run("ccLessonNumber(ctx,'2026-11-30')"),'Class #4');
});
test('group numbering counts common historic dates once and never counts separate individual dates',()=>{
 const {run}=setupUnified(true);
 run("ctx.lessons.push({student_id:'s1',lesson_date:'2026-11-09',title:'Class #1',topic:'Intro'},{student_id:'s2',lesson_date:'2026-11-09',title:'Class #1',topic:'Intro'},{student_id:'s1',lesson_date:'2026-11-16',title:'Class #2',topic:'Extra'},{student_id:'s1',group_id:'g1',lesson_date:'2026-11-23',title:'Class #2'},{student_id:'s2',group_id:'g1',lesson_date:'2026-11-23',title:'Class #2'})");
 assert.equal(run("ccLessonNumber(ctx,'2026-11-30')"),'Class #3');
});
test('material form appears only for realized sessions and targets present group members',()=>{
 const {run}=setupUnified(true);
 assert.equal(run("ccLessonForm(ctx,draft,'2026-11-23',ccDateState(ctx,draft,'2026-11-23'))"),'');
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','done',{s1:'absent',s2:'inherit'},'18:00','','',true)");
 const html=run("ccLessonForm(ctx,draft,'2026-11-23',ccDateState(ctx,draft,'2026-11-23'))");
 assert.match(html,/Class #1/);assert.match(html,/Slides compartilhados/);
 assert.match(html,/Arraste e solte os materiais aqui/);assert.match(html,/Two/);assert.doesNotMatch(html,/One/);assert.doesNotMatch(html,/Adicionar ao próximo salvamento/);
});
test('lesson drafts refuse save when the underlying class is not completed',()=>{
 const {run}=setupUnified();
 run("ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',automatic:true,files:[]})");
 assert.throws(()=>run("ccValidateLessonDrafts(ctx,draft)"),/Realizada/);
});
test('flush sends explicit manual titles and preserves attendance boundary',async()=>{
 const {run,ctx}=setupUnified(true);ctx.calls=[];
 ctx.sb={rpc:async(name,args)=>{ctx.calls.push({name,args});return {}}};
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','done',{s1:'absent',s2:'inherit'},'18:00','','',true);ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',automatic:false,title:'Class #12',topic:'Topic',files:[]})");
 await run("ccFlushLessons(ctx,draft)");
 assert.equal(ctx.calls[0].name,'portal_calendar_lesson_save');
 assert.deepEqual(Array.from(ctx.calls[0].args.p_members),['s2']);
 assert.equal(ctx.calls[0].args.p_title,'Class #12');
 assert.equal(run("ccLessonMap(ctx).size"),0);
});

test('drag upload keeps the original file classification rules and permits correction',()=>{
 const {run}=setupUnified();
 assert.equal(run("inferQuickResourceType('Report - Class 39 - Ana.pdf')"),'rep');
 assert.equal(run("inferQuickResourceType('39 - Conversation.pdf')"),'ppt');
 assert.equal(run("inferQuickResourceType('Conversation.pptx')"),'ppt');
 assert.equal(run("inferQuickResourceType('Practice.docx')"),'ex');
 assert.equal(run("inferQuickResourceType('Reading.pdf')"),'pdf');
 const html=run("ccLessonFilesHtml({files:[{file:{name:'Report - Class 39.pdf'},type:'rep'}]},ctx,['s1'])");
 assert.match(html,/value="rep" selected/);
 assert.match(html,/ccChangeLessonFileType/);
 assert.doesNotMatch(html,/Destinatário do relatório/);
});
test('group report requires explicit eligible recipient; shared materials do not',()=>{
 const {run}=setupUnified(true);
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','done',{s1:'absent',s2:'inherit'},'18:00','','',true);ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',automatic:true,files:[{file:{name:'Report - Class 1.pdf'},type:'rep',student:null}]})");
 const html=run("ccLessonFilesHtml(ccLessonMap(ctx).get('2026-11-23'),ctx,ccLessonTargets(ctx,draft,'2026-11-23'))");
 assert.match(html,/Selecione o aluno/);assert.match(html,/value="s2"/);assert.doesNotMatch(html,/value="s1"/);
 assert.throws(()=>run("ccValidateLessonDrafts(ctx,draft)"),/Escolha um integrante presente/);
 run("ccLessonMap(ctx).get('2026-11-23').files[0].student='s1'");
 assert.throws(()=>run("ccValidateLessonDrafts(ctx,draft)"),/Escolha um integrante presente/);
 run("ccLessonMap(ctx).get('2026-11-23').files[0].student='s2'");
 assert.doesNotThrow(()=>run("ccValidateLessonDrafts(ctx,draft)"));
});

test('one drop stages mixed file types automatically without an extra add-to-save button',()=>{
 const {run,ctx}=setupUnified();
 const elements=new Map([['cc-lesson-title',{value:'Class #1'}],['cc-lesson-topic',{value:'Topic'}],['cc-lesson-auto',{checked:true}],['cc-lesson-files',{innerHTML:''}]]);
 ctx.document={getElementById:id=>elements.get(id)||null};
 run("ccSelected='2026-11-23';draft.payloads.s1.events['2026-11-23']={status:'done'};ccAddLessonFiles([{name:'01 - slides.pdf'},{name:'Report - Class 1.pdf'},{name:'Practice.docx'}])");
 assert.equal(run("ccLessonMap(ctx).get(ccSelected).files.map(r=>r.type).join(',')"),'ppt,rep,ex');
 assert.equal(run("draft.dirty"),true);
 assert.match(elements.get('cc-lesson-files').innerHTML,/Report - Class 1.pdf/);
 run("ccChangeLessonFileType(2,'pdf');ccRemoveLessonFile(0)");
 assert.equal(run("ccLessonMap(ctx).get(ccSelected).files.map(r=>r.type).join(',')"),'rep,pdf');
});

test('automatic numbering is a compact checkbox immediately after the editable title',()=>{
 const {run}=setupUnified();
 run("draft.payloads.s1.events['2026-11-23']={status:'done'}");
 const html=run("ccLessonForm(ctx,draft,'2026-11-23',ccDateState(ctx,draft,'2026-11-23'))");
 assert.match(html,/<label class="cc-lesson-number-toggle"><input type="checkbox" id="cc-lesson-auto" checked onchange="ccLessonAuto\(\)">/);
 assert.ok(html.indexOf('id="cc-lesson-title"')<html.indexOf('id="cc-lesson-auto"'));
 assert.ok(html.indexOf('id="cc-lesson-auto"')<html.indexOf('id="cc-lesson-topic"'));
 const css=readFileSync('admin-crm.css','utf8');
 assert.match(css,/\.cc-lesson-number-toggle input\[type="checkbox"\]\{[^}]*width:15px;height:15px/);
});

test('both calendar contexts share a responsive grid for habitual schedule and changes',async()=>{
 const markup=readFileSync('js/admin-calendar-test.js','utf8');
 const css=readFileSync('admin-crm.css','utf8');
 assert.match(markup,/<div class="cc-schedule-grid"><section class="box cc-schedule-card cc-schedule-base"><h3>Horário habitual<\/h3>/);
 assert.match(markup,/<\/section><section class="box cc-schedule-card cc-schedule-changes"><h3>Alterações de horário habitual<\/h3>/);
 assert.match(markup,/<\/section><\/div><\/details><div class="box" id="cc-annual">/);
 assert.match(css,/\.cc-schedule-grid\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,460px\),1fr\)\)/);
 assert.match(css,/\.cc-schedule-card \.cc-schedule-fields>label\{min-width:0/);
});

for(const group of [false,true])test((group?'group':'individual')+': registered lesson actions, staged deletion and undo',async()=>{
 const {run,ctx}=setupUnified(group);ctx.calls=[];
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),rpc:async(name,args)=>{ctx.calls.push({name,args});return {data:3}}};
 run((group?"tgSelected.calendarLessons.push({id:'one',student_id:'s1',group_id:'g1',lesson_date:'2026-11-23',title:'Class #1'},{id:'two',student_id:'s2',group_id:'g1',lesson_date:'2026-11-23',title:'Class #1'});":"currentLessons.push({id:'one',student_id:'s1',lesson_date:'2026-11-23',title:'Class #1'});")+"ctx=ccContext();ccSelected='2026-11-23';ccEditor=()=>{};");
 const html=run("ccLessonForm(ctx,draft,ccSelected,ccDateState(ctx,draft,ccSelected))");
 assert.match(html,/>Editar aula<\/button>/);assert.match(html,/>Excluir aula<\/button>/);
 assert.match(html,/<div class="cc-lesson-header"><div class="cc-lesson-summary">[\s\S]*?Class #1[\s\S]*?<div class="cc-lesson-actions">[\s\S]*?Editar aula[\s\S]*?Excluir aula[\s\S]*?<h4>Materiais da aula<\/h4>/);
 await run("ccStageLessonDelete()");
 assert.equal(ctx.calls.length,0);
 assert.equal(run("ccLessonMap(ctx).get(ccSelected).deleteIds.join(',')"),group?'one,two':'one');
 assert.match(run("ccLessonForm(ctx,draft,ccSelected,ccDateState(ctx,draft,ccSelected))"),/Desfazer exclusão/);
 assert.equal(run("ccDateState(ctx,draft,ccSelected).status"),'');
 assert.equal(run("ccDateState(ctx,draft,'2026-11-30').status"),'planned');
 run("ccUndoLessonDelete()");assert.equal(run("ccLessonMap(ctx).size"),0);
 assert.equal(run("ccDateState(ctx,draft,ccSelected).rows[0].status"),'done');
 await run("ccStageLessonDelete()");run("ccValidateLessonDrafts(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};loadLessonsFor=async()=>{};");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'portal_calendar_save_with_deletions');
 assert.deepEqual(Array.from(ctx.calls[0].args.p_deletions[0].ids),group?['one','two']:['one']);
 assert.equal(ctx.calls[0].args.p_deletions[0].date,'2026-11-23');
 for(const c of ctx.calls[0].args.p_changes)assert.equal(c.payload.events['2026-11-23'].skip,true);
 if(group)assert.equal(ctx.calls[0].args.p_schedule.calendar_events['2026-11-23'].skip,true);
 assert.equal(run("ccLessonMap(ctx).size"),0);
});
test('historical group editing and deletion require an unambiguous matching session',()=>{
 const {run}=setupUnified(true);
 run("ctx.lessons.push({id:'one',student_id:'s1',lesson_date:'2026-11-23',title:'Class #1',topic:'Intro'},{id:'two',student_id:'s2',lesson_date:'2026-11-23',title:'Class #1',topic:'Intro'})");
 assert.equal(run("ccLessonCanManage(ctx,'2026-11-23')"),true);
 run("ctx.lessons.push({id:'extra',student_id:'s1',lesson_date:'2026-11-23',title:'Extra'})");
 assert.equal(run("ccLessonCanManage(ctx,'2026-11-23')"),false);
});
test('delete RPC checks administrative authorization and exact lesson IDs before deleting and renumbering',()=>{
 const sql=readFileSync('supabase-calendar-lesson-numbering.sql','utf8');
 const body=sql.slice(sql.indexOf('create or replace function public.portal_calendar_lesson_delete'),sql.indexOf('create or replace function public.portal_calendar_save_with_deletions'));
 assert.match(body,/security invoker/);assert.match(body,/not coalesce\(public\.is_admin\(\),false\)/);
 assert.match(body,/ids <@ p_ids and p_ids <@ ids/);assert.match(body,/delete from public\.lessons where id=any\(ids\)/);
 assert.match(body,/portal_calendar_resequence/);assert.doesNotMatch(body,/delete from storage/);
});

test('atomic lesson deletion failure leaves original calendar and deletion draft intact',async()=>{
 const {run,ctx}=setupUnified();
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),rpc:async()=>({error:new Error('revision conflict')})};
 run("currentLessons.push({id:'one',student_id:'s1',lesson_date:'2026-11-23',title:'Class #1'});ctx=ccContext();ccSelected='2026-11-23';ccEditor=()=>{};");await run("ccStageLessonDelete()");
 await run("ccSaveAll()");
 assert.equal(run("ccLessonMap(ctx).size"),1);
 assert.equal(run("ccDrafts.get(ctx.key).dirty"),true);
 assert.equal(run("ccRead('s1').events['2026-11-23']"),undefined);
 run("ccUndoLessonDelete()");
 assert.equal(run("ccDateState(ctx,ccDraft(ctx),'2026-11-23').status"),'done');
});
test('prospective deletion removes manual completion and writes an exception without changing other dates',async()=>{
 const {run}=setupUnified();
 run("currentLessons.push({id:'one',student_id:'s1',lesson_date:'2026-11-23',title:'Class #1'});ctx=ccContext();ccSelected='2026-11-23';draft.payloads.s1.events[ccSelected]={status:'done'};draft.payloads.s1.events['2026-11-30']={status:'planned'};ccEditor=()=>{};");await run("ccStageLessonDelete()");run("var projected=ccProjectLessonDeletions(ctx,draft);");
 assert.equal(run("projected.payloads.s1.events['2026-11-23'].skip"),true);
 assert.equal(run("ccManualDoneDates(projected.payloads.s1).length"),0);
 assert.equal(run("projected.payloads.s1.events['2026-11-30'].status"),'planned');
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].status"),'done');
});
test('deletion SQL wraps exact scoped deletion and revision-checked calendar saves in one function',()=>{
 const sql=readFileSync('supabase-calendar-lesson-numbering.sql','utf8');
 const body=sql.slice(sql.indexOf('create or replace function public.portal_calendar_save_with_deletions'),sql.indexOf('create or replace function public.portal_calendar_lesson_save'));
 assert.match(body,/security invoker/);assert.match(body,/Missing calendar deletion/);assert.match(body,/Other lesson on this date/);
 assert.match(body,/portal_calendar_lesson_delete\(p_group,p_student,day,ids\)/);
 assert.match(body,/portal_group_calendar_save\(p_group,p_schedule,p_changes\)/);
 assert.match(body,/save_admin_calendar\(p_student::text/);
});

test('isolated demo persists deletion and mirrors an empty group date into both individual calendars',async()=>{
 const {randomUUID}=await import('node:crypto');
 const c=vm.createContext({console,crypto:{randomUUID},window:{addEventListener(){}},document:{getElementById(){return null}},portalAlert(){},portalConfirm:()=>true});
 vm.runInContext(code+'\n'+lessonCode+'\n'+readFileSync('js/calendar-preview-demo.js','utf8').replace('(async()=>{await ccLoadCloud();demoSelect(false)})();',''),c);
 const run=s=>vm.runInContext(s,c);
 await run("ccLoadCloud();");
 run("ccRender=()=>{};ccEditor=()=>{};ccRefreshGrid=()=>{};tgGroups=[demoGroup];tgSelected=demoGroup;currentView='turmas';tgTab='calendar';demoRefresh();ccSelected='2026-11-19';");await run("ccStageLessonDelete()");
 await run("ccSaveAll()");
 assert.equal(run("demoLessons.filter(l=>l.group_id===demoGroup.id&&l.lesson_date==='2026-11-19').length"),0);
 assert.equal(run("ccDateState(ccContext(),ccDraft(),'2026-11-19').status"),'');
 assert.equal(run("ccDateState(ccContext(),ccDraft(),'2026-11-26').status"),'done');
 for(const id of ['demo-2','demo-3']){
  run("currentView='student';currentTab='calendario';currentStudent=students.find(s=>s.id==='"+id+"');demoRefresh()");
  assert.equal(run("ccRead(currentStudent.id).events['2026-11-19'].skip"),true);
  assert.equal(run("ccDateState(ccContext(),ccDraft(),'2026-11-19').status"),'');
 }
 run("currentStudent=students[0];demoRefresh();ccSelected='2026-11-19';");await run("ccStageLessonDelete()");
 await run("ccSaveAll()");
 assert.equal(run("demoLessons.filter(l=>l.student_id==='demo-1'&&l.lesson_date==='2026-11-19').length"),0);
 assert.equal(run("ccDateState(ccContext(),ccDraft(),'2026-11-19').status"),'');
 assert.equal(run("demoLessons.find(l=>l.student_id==='demo-1'&&l.lesson_date==='2026-11-26').title"),'Class #1');
});

test('habitual schedule settings are collapsed by default and contain the original cards',()=>{
 const {run,ctx}=setupUnified();const elements=new Map();
 const elem=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',value:'',textContent:'',querySelector:q=>elem(q.slice(1))});return elements.get(id)};
 ctx.document={getElementById:elem,querySelectorAll:()=>[]};
 run("ccRender()");
 assert.match(elem('tab-content').innerHTML,/<details class="cc-schedule-settings" id="cc-schedule-settings"  ontoggle=/);
 assert.match(elem('tab-content').innerHTML,/Configurar horário habitual/);
 run("draft.scheduleOpen=true;ccRender()");
 assert.match(elem('tab-content').innerHTML,/<details class="cc-schedule-settings" id="cc-schedule-settings" open/);
});
test('quick actions depend on date state and keep full status controls accessible',()=>{
 const {run}=setupUnified();
 const planned=run("ccQuickDayActions(ctx,{status:'planned',real:false})");
 for(const label of ['Realizar aula','Registrar falta','Reagendar','Excluir registro','Falta com reposição','Falta sem reposição'])assert.match(planned,new RegExp(label));
 assert.doesNotMatch(run("ccQuickDayActions(ctx,{status:'',real:false})"),/Reagendar|Excluir registro/);
 assert.equal(run("ccQuickDayActions(ctx,{status:'done',real:true})"),'');
 const group=setupUnified(true);
 assert.match(group.run("ccQuickDayActions(ctx,{status:'planned',real:false})"),/Falta de todos os integrantes/);
});
test('registered lesson consultation hides edit fields by default, shows title and unique shared files, and can enter and leave editing',()=>{
 const {run}=setupUnified(true);
 run("ctx.lessons.push({id:'a',student_id:'s1',group_id:'g1',lesson_date:'2026-11-23',title:'Class #7',topic:'Conversation',resources:[{type:'ppt',name:'Slides.pdf',file_path:'group/slides.pdf'}]},{id:'b',student_id:'s2',group_id:'g1',lesson_date:'2026-11-23',title:'Class #7',topic:'Conversation',resources:[{type:'ppt',name:'Slides.pdf',file_path:'group/slides.pdf'}]});");
 const expression="ccLessonForm(ctx,draft,'2026-11-23',ccDateState(ctx,draft,'2026-11-23'))";
 const view=run(expression);
 assert.match(view,/<h3>Conversation<\/h3><p>Class #7<\/p>/);
 assert.match(view,/id="cc-lesson-edit-fields" hidden/);
 assert.equal((view.split('id="cc-lesson-edit-fields"')[0].match(/Slides\.pdf/g)||[]).length,1);
 run("draft.editLessonDate='2026-11-23'");
 const edit=run(expression);
 assert.doesNotMatch(edit,/id="cc-lesson-edit-fields" hidden/);
 assert.match(edit,/Concluir edição/);assert.match(edit,/id="cc-lesson-title"/);
 run("draft.editLessonDate=''");
 assert.match(run(expression),/id="cc-lesson-edit-fields" hidden/);
});

for(const group of [false,true]){
 test((group?'group':'individual')+': registered date move preserves records, uses single RPC and includes calendar projection',async()=>{
  const {run,ctx}=setupUnified(group);ctx.calls=[];
  ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),rpc:async(name,args)=>{ctx.calls.push({name,args});return {data:3}}};
  run(`ctx.lessons.push({id:'a',student_id:'s1',lesson_date:'2026-11-23',title:'Class #2',topic:'Topic',group_id:${group?"'g1'":"null"},resources:[{id:'resource-a'}]});`);
  if(group)run("ctx.lessons.push({id:'b',student_id:'s2',lesson_date:'2026-11-23',title:'Class #2',topic:'Topic',group_id:'g1'});");else run("currentLessons=ctx.lessons");
  run("ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',newDate:'2027-01-01',automatic:true,topic:'Topic',files:[]});ccMarkDirty(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};loadLessonsFor=async()=>{}");
  assert.equal(run("ccLessonNumber(ctx,'2027-01-01')"),'Class #1');
  assert.equal(run("ccProjectLessonMoves(ctx,draft).payloads.s1.events['2026-11-23'].skip"),true);
  assert.equal(run("ccProjectLessonMoves(ctx,draft).payloads.s1.events['2027-01-01'].status"),'done');
  assert.equal(run("ctx.lessons[0].resources[0].id"),'resource-a');
  assert.equal(run("draft.payloads.s1.events['2026-11-23']"),undefined);
  await run("ccSaveAll()");
  assert.equal(ctx.calls.length,1);assert.equal(ctx.calls[0].name,'portal_calendar_save_with_moves');
  assert.deepEqual(Array.from(ctx.calls[0].args.p_moves[0].ids),group?['a','b']:['a']);
  assert.equal(ctx.calls[0].args.p_moves[0].to,'2027-01-01');
  if(group)assert.equal(ctx.calls[0].args.p_schedule.calendar_events['2027-01-01'].status,'done');
 });
 test((group?'group':'individual')+': holidays are gray and allow exceptional completed lessons',()=>{
  const {run}=setupUnified(group);
  assert.equal(run("ccNationalHolidays2027.length"),10);
  assert.equal(run("ccGlobalStatus('2027-11-20')"),'holiday');
  assert.equal(run("ccDateState(ctx,draft,'2027-01-01').status"),'holiday');
  if(group)run("ccStageGroupDate(ctx,draft,'2027-01-01','done',{},'18:00','','')");
  else run("draft.payloads.s1.events['2027-01-01']={status:'done',time:'18:00'}");
  assert.equal(run("ccDateState(ctx,draft,'2027-01-01').status"),'done');
  assert.equal(run("ccUnavailable('2027-01-01','done')"),'Confraternização Universal');
  run("ccCloud.set('global',{payload:[{start:'2026-12-18',end:'2027-01-03',status:'break'}]})");
  assert.equal(run("ccGlobalStatus('2026-12-22')"),'break');
  assert.equal(run("ccGlobalStatus('2027-01-01')"),'holiday');
 });
}
test('move to occupied date refuses without mutating draft',()=>{
 const {run}=setupUnified();
 run("ctx.lessons.push({id:'a',student_id:'s1',lesson_date:'2026-11-23'},{id:'b',student_id:'s1',lesson_date:'2026-11-24'});ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',newDate:'2026-11-24',automatic:true,files:[]})");
 assert.throws(()=>run("ccProjectLessonMoves(ctx,draft)"),/Já há/);
 assert.equal(run("Object.keys(draft.payloads.s1.events).length"),0);
});
test('partial group move keeps absent attendee and existing reschedule link',()=>{
 const {run}=setupUnified(true);
 run("ctx.lessons.push({id:'a',student_id:'s1',lesson_date:'2026-11-24',group_id:'g1'});draft.schedule.events['2026-11-23']={status:'rescheduled',rescheduled_to:'2026-11-24'};draft.schedule.events['2026-11-24']={status:'done',rescheduled_from:'2026-11-23'};for(const id of ['s1','s2']){draft.payloads[id].events['2026-11-23']={status:'rescheduled',rescheduled_to:'2026-11-24',group_id:'g1'};draft.payloads[id].events['2026-11-24']={status:id==='s1'?'done':'absent',group_id:'g1',group_status:'done',rescheduled_from:'2026-11-23',...(id==='s2'?{attendance_override:'absent'}:{})}};ccLessonMap(ctx).set('2026-11-24',{date:'2026-11-24',newDate:'2026-11-25',automatic:true,files:[]});var projected=ccProjectLessonMoves(ctx,draft)");
 assert.equal(run("projected.payloads.s2.events['2026-11-25'].attendance_override"),'absent');
 assert.equal(run("projected.payloads.s1.events['2026-11-23'].rescheduled_to"),'2026-11-25');
 assert.equal(run("projected.schedule.events['2026-11-23'].rescheduled_to"),'2026-11-25');
});
test('new move RPC verifies exact IDs, wraps edits and calendar save, keeps resources',()=>{
 const sql=readFileSync('supabase-calendar-lesson-moves.sql','utf8');
 assert.match(sql,/security invoker set search_path=''/);
 assert.match(sql,/public\.is_admin\(\)/);
 assert.match(sql,/expected:=public\.portal_calendar_lesson_ids/);
 assert.match(sql,/update public\.lessons set lesson_date=destination/);
 assert.match(sql,/perform public\.portal_calendar_lesson_save/);
 assert.match(sql,/public\.portal_calendar_save_with_deletions/);
 assert.match(sql,/public\.portal_group_calendar_save/);
 assert.match(sql,/public\.save_admin_calendar/);
 assert.doesNotMatch(sql,/delete from public\.lessons/);
});

test('rescheduling waits for explicit confirmation instead of submitting a partial year',()=>{
 const {run,ctx}=setupUnified();
 const source=readFileSync('js/admin-calendar-test.js','utf8');
 assert.match(source,/id="cc-reschedule-date" type="date" min="1900-01-01" max="9999-12-31"/);
 assert.doesNotMatch(source,/id="cc-reschedule-date"[^>]*onchange=/);
 assert.match(source,/onclick="ccApplyReschedule\(\)">Confirmar reagendamento/);
 const input={value:'0002-11-24',validity:{valid:false},reportValidity(){},focus(){}};
 ctx.document={getElementById(id){return id==='cc-reschedule-date'?input:{value:id==='cc-time'?'18:00':''}}};
 run("ccSelected='2026-11-23';ccUpdateToolbar=()=>{};ccRefreshGrid=()=>{};ccEditor=()=>{}");
 assert.equal(run("ccApplyReschedule()"),false);
 assert.equal(run("Object.keys(draft.payloads.s1.events).length"),0);
 input.value='2026-11-24';input.validity.valid=true;
 assert.equal(run("ccApplyReschedule()"),true);
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].rescheduled_to"),'2026-11-24');
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].status"),'planned');
});

for(const group of [false,true]){
 test((group?'group':'individual')+': registered lesson can change to every status, retain IDs and materials, and persist in draft',()=>{
  const {run}=setup({group});
  run(readFileSync('js/admin-calendar-lessons.js','utf8'));
  run("ctx.lessons.push(...ctx.members.map(s=>({id:'lesson-'+s.id,student_id:s.id,group_id:ctx.group?.id||null,lesson_date:'2026-11-23',title:'Class #1',topic:'Test',resources:[{id:'resource-'+s.id}]})))");
  for(const status of ['planned','done','absent','owed','teacher','holiday','break','vacation']){
   run("ccStageRegisteredStatus(ctx,draft,'2026-11-23',"+JSON.stringify(status)+")");
   const expected=status;
   assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),expected);
   assert.equal(run("ctx.lessons[0].resources[0].id"),'resource-s1');
   assert.equal(run("draft.registeredStatuses['2026-11-23'].ids[0]"),'lesson-s1');
  }
  run("ccStageRegisteredStatus(ctx,draft,'2026-11-23','rescheduled','','2026-11-24')");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'rescheduled');
  assert.equal(run("ccDateState(ctx,draft,'2026-11-24').status"),'planned');
  run("ccStageRegisteredStatus(ctx,draft,'2026-11-23','done')");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'done');
  assert.equal(run("ccDateState(ctx,draft,'2026-11-24').status"),'');
  run("ccStageRegisteredStatus(ctx,draft,'2026-11-23','owed');for(const l of ctx.lessons)l.calendar_status='owed';delete draft.registeredStatuses");
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'owed');
 });
}
test('registered lesson status selector exposes all choices including replacement and rescheduling',()=>{
 const {run}=setup();
 run(readFileSync('js/admin-calendar-lessons.js','utf8'));
 run("ctx.lessons.push({id:'l1',student_id:'s1',lesson_date:'2026-11-23',title:'Class #1'})");
 const html=run("ccRegisteredReplacementFields(ctx,draft,'2026-11-23',ccDateState(ctx,draft,'2026-11-23'))");
 for(const status of ['planned','done','absent','owed','teacher','holiday','break','vacation','rescheduled','replacement_done','replacement_planned'])assert.match(html,new RegExp('value="'+status+'"'));
});
test('registered group absence can be corrected on an individual calendar without affecting the other member',()=>{
 const {run}=setup({group:true});
 run("tgSelected.calendarLessons=[{id:'l1',group_id:'g1',student_id:'s1',lesson_date:'2026-11-23'},{id:'l2',group_id:'g1',student_id:'s2',lesson_date:'2026-11-23'}];currentView='student';currentLessons=[tgSelected.calendarLessons[0]];ctx=ccContext();draft=ccDraft(ctx);ccIndividualAttendance(ctx,draft,'2026-11-23',tgSelected,'absent')");
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'absent');
 assert.equal(run("draft.registeredStatuses['2026-11-23'].ids[0]"),'l1');
 assert.equal(run("Object.hasOwn(draft.payloads,'s2')"),false);
});
test('status corrections are sent in one atomic request with exact IDs and unchanged resources',async()=>{
 const {run,ctx}=setup();
 run(readFileSync('js/admin-calendar-lessons.js','utf8'));
 ctx.calls=[];ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("currentLessons.push({id:'a',student_id:'s1',lesson_date:'2026-11-23',resources:[{id:'r'}]},{id:'b',student_id:'s1',lesson_date:'2026-11-30'});ctx=ccContext();ccStageRegisteredStatus(ctx,draft,'2026-11-23','owed');ccStageRegisteredStatus(ctx,draft,'2026-11-30','teacher');ccMarkDirty(ctx,draft);ccRender=()=>{};loadLessonsFor=async()=>{}");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'portal_calendar_save_registered_statuses');
 assert.equal(ctx.calls[0].args.p_metadata.length,2);
 assert.equal(ctx.calls[0].args.p_metadata[0].ids[0],'a');
 assert.equal(ctx.calls[0].args.p_changes[0].payload.events['2026-11-23'].status,'owed');
 assert.equal(run("currentLessons[0].resources[0].id"),'r');
});

function legacySkipFixture(){
 const result=setup({group:true});
 result.run("tgSelected.start='2026-02-05';tgSelected.days='4';tgSelected.time='21:00';for(const s of students)ccCloud.set(s.id,{revision:2,payload:{start:'2026-02-05',weekdays:'4',time:'21:00',events:s.id==='s2'?{'2026-03-05':{skip:true}}:{}}});ccDrafts.clear();ctx=ccContext();draft=ccDraft(ctx);ccSelected='2026-03-05';");
 return result;
}
test('legacy individual deletion at the habitual group time is resolvable from the group calendar',()=>{
 const {run}=legacySkipFixture();
 assert.equal(run("ccGroupForDate('s2','2026-03-05').id"),'g1');
 assert.equal(run("ccDateState(ctx,draft,ccSelected).status"),'planned');
 assert.equal(run("ccLegacySkipMembers(ctx,draft,ccSelected).map(s=>s.id).join(',')"),'s2');
 assert.doesNotThrow(()=>run("ccCanEditDate(ctx,draft,ccSelected)"));
 run("ccStageGroupDate(ctx,draft,ccSelected,'done',{},'21:00','','')");
 for(const id of ['s1','s2']){
  assert.equal(run(`draft.payloads.${id}.events[ccSelected].status`),'done');
  assert.equal(run(`draft.payloads.${id}.events[ccSelected].group_id`),'g1');
  assert.equal(run(`draft.payloads.${id}.events[ccSelected].skip`),undefined);
 }
 assert.equal(run("draft.schedule.events[ccSelected].status"),'done');
 assert.equal(run("ccRead('s2').events[ccSelected].skip"),true);
});
test('explicit sync of the old exclusion is drafted and saved atomically into both calendars',async()=>{
 const {run,ctx}=legacySkipFixture();ctx.calls=[];
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("ccRefreshGrid=()=>{};ccEditor=()=>{};ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};ccRepairLegacySkip()");
 assert.equal(run('draft.dirty'),true);
 assert.equal(ctx.calls.length,0);
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);assert.equal(ctx.calls[0].name,'portal_group_calendar_save');
 const args=ctx.calls[0].args;assert.equal(args.p_schedule.calendar_events['2026-03-05'].status,'planned');
 for(const record of args.p_changes){assert.equal(record.payload.events['2026-03-05'].group_id,'g1');assert.equal(record.payload.events['2026-03-05'].status,'planned');assert.equal(record.revision,2);}
});
test('old independent skip can be deleted collectively without re-creating the habitual occurrence',()=>{
 const {run}=legacySkipFixture();
 run("ccDeleteDate(ctx,draft,ccSelected)");
 assert.equal(run("draft.schedule.events[ccSelected].skip"),true);
 assert.equal(run("ccDateState(ctx,draft,ccSelected).status"),'');
 for(const id of ['s1','s2'])assert.equal(run(`draft.payloads.${id}.events[ccSelected].skip`),true);
 assert.equal(run("ccDateState(ctx,draft,'2026-03-12').status"),'planned');
});
test('legacy exception rule never adopts linked appointments, different hours, other groups or registered lessons',()=>{
 for(const event of [{skip:true,time:'19:00'},{skip:true,original:'2026-02-26'},{skip:true,group_id:'other'},{status:'done',time:'19:00'}]){
  const {run}=legacySkipFixture();run("draft.payloads.s2.events[ccSelected]="+JSON.stringify(event));
  assert.throws(()=>run("ccCanEditDate(ctx,draft,ccSelected)"),/registro individual/);
 }
 const {run}=legacySkipFixture();
 run("draft.payloads.s2.events['2026-03-06']={status:'planned',rescheduled_from:ccSelected}");
 assert.throws(()=>run("ccCanEditDate(ctx,draft,ccSelected)"),/registro individual/);
 run("delete draft.payloads.s2.events['2026-03-06'];ctx.lessons.push({student_id:'s2',lesson_date:ccSelected})");
 assert.throws(()=>run("ccCanEditDate(ctx,draft,ccSelected)"),/aula cadastrada/);
});
test('group editor exposes the repair and both normal actions; individual editor links back to the group',()=>{
 const {run,ctx}=legacySkipFixture();
 const fields=new Map();
 ctx.document={getElementById(id){if(!fields.has(id))fields.set(id,{innerHTML:'',value:'',insertAdjacentHTML(_,html){this.innerHTML+=html}});return fields.get(id)},querySelectorAll(){return []}};
 run("ccEditor()");
 const html=fields.get('cc-edit').innerHTML;
 assert.match(html,/Sincronizar com a turma/);
 assert.match(html,/Realizar aula/);
 assert.match(html,/Excluir registro/);
 assert.doesNotMatch(html,/Resolva o conflito no calendário individual/);
 run("currentView='student';currentStudent=students[1];ccDrafts.clear();ccEditor()");
 const own=fields.get('cc-edit').innerHTML;
 assert.match(own,/Há uma exclusão individual antiga/);
 assert.match(own,/Abrir calendário da turma/);
});

test('explicit group absence without replacement persists across group and individual calendars and never creates a pending replacement',async()=>{
 const {run,ctx}=setupUnified(true);ctx.calls=[];
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("ccStageGroupDate(ctx,draft,'2026-11-23','absent',{},'18:00','','');ccSelected='2026-11-23';");
 assert.equal(run("ccDateState(ctx,draft,ccSelected).status"),'absent');
 assert.equal(run("ccDateState(ctx,draft,ccSelected).rows.map(r=>r.status).join(',')"),'absent,absent');
 assert.equal(run("ccRegisteredReplacementAvailable(ctx,draft,'2026-11-24',ccSelected)"),false);
 assert.throws(()=>run("ccStageGroupDate(ctx,draft,'2026-11-24','planned',{},'18:00','',ccSelected)"),/reposição exige/);
 const elements=new Map();
 ctx.document={getElementById(id){if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:''});return elements.get(id)}};
 run("ccDate=new Date(2026,10,23);ccRefreshGrid()");
 assert.match(elements.get('cc-annual').innerHTML,/1 faltas sem reposição · 0 reposições pendentes/);
 run("ccMarkDirty(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};ccFinishInput=()=>true;");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'portal_group_calendar_save');
 assert.equal(ctx.calls[0].args.p_schedule.calendar_events['2026-11-23'].status,'absent');
 for(const change of ctx.calls[0].args.p_changes)assert.equal(change.payload.events['2026-11-23'].status,'absent');
 run("tgSelected.calendar_events=draft.schedule.events;for(const s of students)ccCloud.set(s.id,{revision:3,payload:draft.payloads[s.id]});ccDrafts.clear()");
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),false);
 assert.equal(run("tgGroupReplacementRows().length"),0);
 for(let i=0;i<2;i++){
  run("currentView='student';currentStudent=students["+i+"];ctx=ccContext();draft=ccDraft(ctx)");
  assert.equal(run("ccData(currentStudent).events['2026-11-23'].status"),'absent');
  assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'absent');
  assert.equal(run("ccPending(ccData(currentStudent))"),0);
 }
});
test('registered group absence without replacement keeps lesson IDs and materials and saves absent for every student',async()=>{
 const {run,ctx}=setupUnified(true);ctx.calls=[];
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("ctx.lessons.push(...ctx.members.map(s=>({id:'lesson-'+s.id,student_id:s.id,group_id:'g1',lesson_date:'2026-11-23',title:'Class #1',resources:[{id:'resource-'+s.id}]})));ccStageRegisteredStatus(ctx,draft,'2026-11-23','absent');ccMarkDirty(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};");
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'absent');
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);assert.equal(ctx.calls[0].name,'portal_calendar_save_registered_statuses');
 const args=ctx.calls[0].args;
 assert.equal(args.p_schedule.calendar_events['2026-11-23'].status,'absent');
 assert.deepEqual(Array.from(args.p_metadata[0].ids),['lesson-s1','lesson-s2']);
 for(const change of args.p_changes)assert.equal(change.payload.events['2026-11-23'].status,'absent');
 assert.equal(args.p_deletions.length,0);
 assert.equal(run("ctx.lessons[0].resources[0].id"),'resource-s1');
});
test('changing a collective debt to no replacement refuses to orphan a linked makeup; both absences still support an explicit debt',()=>{
 const {run}=setupUnified(true);
 run("ccStageGroupDate(ctx,draft,'2026-11-23','owed',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-24','planned',{},'18:00','','2026-11-23')");
 assert.throws(()=>run("ccStageGroupDate(ctx,draft,'2026-11-23','absent',{},'18:00','','')"),/reposiç[aã]o vinculada/);
 assert.equal(run("draft.schedule.events['2026-11-23'].status"),'owed');
 assert.equal(run("draft.schedule.events['2026-11-24'].original"),'2026-11-23');
 run("ccDeleteDate(ctx,draft,'2026-11-24');ccStageGroupDate(ctx,draft,'2026-11-23','absent',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','owed',{},'18:00','','')");
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'owed');
});
test('legacy group records explicitly marked absent do not infer debt from raw owed statuses',()=>{
 const {run}=setup({group:true});
 run("tgSelected.calendar_events={'2026-11-23':{status:'absent',time:'18:00'}};for(const id of tgSelected.members)ccCloud.set(id,{revision:3,payload:{events:{'2026-11-23':{status:'owed',group_id:'g1',group_status:'absent'}}}});ccDrafts.clear();draft=ccDraft(ctx)");
 assert.equal(run("ccDateState(ctx,draft,'2026-11-23').status"),'absent');
 assert.equal(run("ccData(students[0]).events['2026-11-23'].status"),'absent');
 assert.equal(run("tgGroupReplacementEligible('g1','2026-11-23')"),false);
});
test('registered absence with an existing makeup cannot be reclassified as non-replaceable until its link is removed',()=>{
 const {run}=setupUnified(true);
 run("ctx.lessons.push(...ctx.members.map(s=>({id:'lesson-'+s.id,student_id:s.id,group_id:'g1',lesson_date:'2026-11-23',title:'Class #1'})));ccStageRegisteredStatus(ctx,draft,'2026-11-23','owed');for(const id of ['s1','s2'])draft.payloads[id].events['2026-11-24']={status:'planned',original:'2026-11-23',group_id:'g1'};draft.schedule.events['2026-11-24']={status:'planned',original:'2026-11-23'}");
 assert.throws(()=>run("ccStageRegisteredStatus(ctx,draft,'2026-11-23','absent')"),/reposiç[aã]o vinculada/);
 assert.equal(run("draft.schedule.events['2026-11-23'].status"),'owed');
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].original"),'2026-11-23');
});

test('both administrative calendars share two independent side-by-side cards with a narrow-screen fallback',()=>{
 const js=readFileSync('js/admin-calendar-test.js','utf8'),css=readFileSync('admin-crm.css','utf8');
 assert.match(js,/<div class="cc-calendar-workspace"><div class="cc-calendar-columns"><div class="box cc-month-panel">/);
 assert.match(js,/<div class="cc-month-grid" id="cc-grid"><\/div><\/div><section class="box cc-day-panel"[^>]*>[\s\S]*?<div id="cc-edit"><\/div><\/section>/);
 assert.match(css,/\.cc-calendar-columns\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/@container \(min-width:850px\)\{\s*\.admin-crm \.cc-calendar-columns\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.cc-day-panel:has\(#cc-edit:not\(:empty\)\) \.cc-day-placeholder\{display:none\}/);
});

test('individual makeup marked absent without replacement retains its original link and closes debt',()=>{
 const {run,ctx}=setupUnified();
 run("draft.payloads.s1.events={'2026-11-23':{status:'owed'},'2026-11-24':{status:'planned',original:'2026-11-23'}};ccSelected='2026-11-24'");
 assert.equal(run("ccPending(draft.payloads.s1)"),1);
 ctx.document={getElementById:id=>({value:({'cc-status':'absent','cc-original':'','cc-time':'18:00','cc-notes':''})[id]})};
 run("ccMarkDirty=()=>{};ccRefreshGrid=()=>{};ccEditor=()=>{}");
 assert.equal(run("ccApplyDay()"),true);
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].original"),'2026-11-23');
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].status"),'absent');
 assert.equal(run("ccPending(draft.payloads.s1)"),0);
 assert.equal(run("ccReplacementAvailable(draft.payloads.s1,'2026-11-23','2026-11-25',[])"),false);
 assert.equal(run("ccReplacementAvailable(draft.payloads.s1,'2026-11-24','2026-11-25',[])"),false);
 assert.equal(run("ccReplacementAvailable(draft.payloads.s1,'2026-11-23','2026-11-24',[])"),true);
 run("ccCloud.set('s1',{revision:3,payload:draft.payloads.s1})");
 assert.equal(run("crmStudentMetrics(students[0],[]).pending"),0);
 assert.equal(run("crmStudentMetrics(students[0],[]).count"),1);
});
test('collective missed makeup closes the debt for both members and leaves no collective pending row after saving',async()=>{
 const {run,ctx}=setupUnified(true);ctx.calls=[];
 ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:4}}};
 run("ccStageGroupDate(ctx,draft,'2026-11-23','owed',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-24','planned',{},'18:00','','2026-11-23')");
 run("tgSelected.calendar_events=ccClone(draft.schedule.events);for(const s of students)ccCloud.set(s.id,{revision:3,payload:ccClone(draft.payloads[s.id])})");
 assert.equal(run("tgGroupReplacementRows().length"),1);
 run("draft=ccDraft(ctx);ccStageGroupDate(ctx,draft,'2026-11-24','absent',{},'18:00','','')");
 for(const id of ['s1','s2']){
  assert.equal(run("draft.payloads."+id+".events['2026-11-24'].original"),'2026-11-23');
  assert.equal(run("draft.payloads."+id+".events['2026-11-24'].status"),'absent');
  assert.equal(run("ccPending(draft.payloads."+id+")"),0);
 }
 assert.equal(run("draft.schedule.events['2026-11-24'].original"),'2026-11-23');
 assert.throws(()=>run("ccStageGroupDate(ctx,draft,'2026-11-25','planned',{},'18:00','','2026-11-23')"),/reposiç[aã]o exige/);
 const elements=new Map();
 ctx.document={getElementById(id){if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:''});return elements.get(id)}};
 run("ccRefreshGrid()");
 assert.match(elements.get('cc-annual').innerHTML,/0 reposições pendentes/);
 run("ccMarkDirty(ctx,draft);ccRender=()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{};ccFinishInput=()=>true");
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1);
 assert.equal(ctx.calls[0].name,'portal_group_calendar_save');
 const args=ctx.calls[0].args;
 assert.equal(args.p_schedule.calendar_events['2026-11-24'].original,'2026-11-23');
 for(const change of args.p_changes)assert.equal(change.payload.events['2026-11-24'].original,'2026-11-23');
 run("tgSelected.calendar_events=ccClone(draft.schedule.events);for(const s of students)ccCloud.set(s.id,{revision:4,payload:ccClone(draft.payloads[s.id])})");
 assert.equal(run("tgGroupReplacementRows().length"),0);
 assert.equal(run("ccPending(ccData(students[0]))"),0);
 assert.equal(run("ccPending(ccData(students[1]))"),0);
});
for(const group of [false,true])test((group?'group':'individual')+': already registered makeup can be forfeited without losing materials or its original date',()=>{
 const {run}=setupUnified(group);
 if(group)run("ccStageGroupDate(ctx,draft,'2026-11-23','owed',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-24','planned',{},'18:00','','2026-11-23')");
 else run("draft.payloads.s1.events={'2026-11-23':{status:'owed'},'2026-11-24':{status:'planned',original:'2026-11-23'}}");
 run("ctx.lessons.push(...ctx.members.map(s=>({id:'lesson-'+s.id,student_id:s.id,group_id:ctx.group?.id||null,lesson_date:'2026-11-24',title:'Class #1',calendar_status:'planned',resources:[{id:'resource-'+s.id}]})));ccStageRegisteredStatus(ctx,draft,'2026-11-24','absent')");
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].original"),'2026-11-23');
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].status"),'absent');
 assert.equal(run("ctx.lessons[0].resources[0].id"),'resource-s1');
 assert.equal(run("ccRegisteredReplacementAvailable(ctx,draft,'2026-11-25','2026-11-23')"),false);
 assert.equal(run("ccRegisteredReplacementAvailable(ctx,draft,'2026-11-24','2026-11-23')"),true);
 if(group)assert.equal(run("draft.payloads.s2.events['2026-11-24'].original"),'2026-11-23');
 run("ccStageRegisteredStatus(ctx,draft,'2026-11-24','done','2026-11-23')");
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].status"),'done');
});
test('only a completed or missed-without-replacement makeup settles the debt; skipped and planned remain pending',()=>{
 const {run}=setupUnified();
 run("var sample={events:{'2026-11-23':{status:'owed'},'2026-11-24':{status:'planned',original:'2026-11-23'}}}");
 assert.equal(run("ccPending(sample)"),1);
 assert.equal(run("ccReplacementAvailable(sample,'2026-11-23','2026-11-25',[])"),false);
 run("sample.events['2026-11-24'].status='absent'");
 assert.equal(run("ccPending(sample)"),0);
 run("sample.events['2026-11-24'].skip=true");
 assert.equal(run("ccPending(sample)"),1);
 assert.equal(run("ccReplacementAvailable(sample,'2026-11-23','2026-11-25',[])"),true);
 run("delete sample.events['2026-11-24'].skip;sample.events['2026-11-24'].status='done'");
 assert.equal(run("ccPending(sample)"),0);
});
test('grammar drafts persist for the same recipients as lesson materials',async()=>{
 const {run,ctx}=setupUnified(true);ctx.calls=[];
 ctx.sb={rpc:async(name,args)=>{ctx.calls.push({name,args});return {}}};
 run("ccStageGroupDate(ctx,draft,'2026-11-23','done',{},'18:00','','');ccStageGroupDate(ctx,draft,'2026-11-23','done',{s1:'absent',s2:'inherit'},'18:00','','',true);ccLessonMap(ctx).set('2026-11-23',{date:'2026-11-23',automatic:false,title:'Class #12',topic:'Topic',grammar:'Present Perfect',files:[]})");
 await run("ccFlushLessons(ctx,draft)");
 assert.equal(ctx.calls[0].name,'portal_calendar_lesson_save_with_grammar');
 assert.equal(ctx.calls[0].args.p_grammar,'Present Perfect');
 assert.deepEqual(Array.from(ctx.calls[0].args.p_members),['s2']);
});

for(const group of [false,true])test((group?'group':'individual')+': select original absence for an existing completed lesson and save directly without recreating materials',async()=>{
 const {run,ctx}=setupUnified(group);
 const source='2026-11-16',date='2026-11-23';
 if(group)run("ccStageGroupDate(ctx,draft,'2026-11-16','owed',{},'18:00','','')");
 else run("draft.payloads.s1.events['2026-11-16']={status:'owed'}");
 run("ctx.lessons.push(...ctx.members.map(s=>({id:'lesson-'+s.id,student_id:s.id,group_id:ctx.group?.id||null,lesson_date:'2026-11-23',title:'Class #4',calendar_status:'done',resources:[{id:'resource-'+s.id}]})));if(!ctx.group)currentLessons=ctx.lessons;ccSelected='2026-11-23';ccEditor=()=>{};ccRefreshGrid=()=>{};ccRender=()=>{};loadLessonsFor=async()=>{};ccLoadCloud=async()=>{};tgLoad=async()=>{}");
 const fields={'cc-registered-status':{value:'replacement_done',dataset:{}},'cc-registered-source':{},'cc-registered-move':{},'cc-registered-original':{value:''},'cc-save-all':{disabled:true},'cc-discard':{disabled:true}};
 ctx.document.getElementById=id=>fields[id]||null;
 ctx.portalAlert=message=>{throw Error(message)};
 ctx.calls=[];ctx.sb={from:()=>({select(){return this},in(){return this},async limit(){return {data:[]}}}),async rpc(name,args){ctx.calls.push({name,args});return {data:3}}};
 run("ccRegisteredStatusFields()");
 assert.equal(fields['cc-save-all'].disabled,false);
 assert.equal(run("draft.dirty"),false);
 // Saving without choosing an original is blocked, while the UI remains editable.
 const alerts=[];ctx.portalAlert=m=>alerts.push(m);
 await run("ccSaveAll()");
 assert.match(alerts[0],/Selecione a falta original/);
 assert.equal(ctx.calls.length,0);assert.equal(run("ccRegisteredInputPending()"),true);
 fields['cc-registered-original'].value=source;
 if(group)run("ccRegisteredSourceChanged()"); // automatic staging on ordinary selection
 // The individual case exercises saving directly, even if change was not dispatched.
 await run("ccSaveAll()");
 assert.equal(ctx.calls.length,1,JSON.stringify(alerts));
 assert.equal(ctx.calls[0].name,'portal_calendar_save_registered_statuses');
 for(const change of ctx.calls[0].args.p_changes){
  assert.equal(change.payload.events[date].original,source);
  assert.equal(change.payload.events[date].status,'done');
 }
 assert.equal(ctx.calls[0].args.p_metadata[0].ids[0],'lesson-s1');
 assert.equal(run("ctx.lessons[0].resources[0].id"),'resource-s1');
 assert.equal(alerts.length,1);
});
test('registered lesson reschedule stays pending until the full valid date is supplied',()=>{
 const {run,ctx}=setupUnified();
 run("ctx.lessons.push({id:'registered',student_id:'s1',lesson_date:'2026-11-23',calendar_status:'done'});currentLessons=ctx.lessons;ccSelected='2026-11-23';ccEditor=()=>{};ccRefreshGrid=()=>{}");
 const fields={'cc-registered-status':{value:'rescheduled',dataset:{}},'cc-registered-source':{},'cc-registered-move':{},'cc-registered-to':{value:'0002-11-24',validity:{valid:false}},'cc-save-all':{},'cc-discard':{}};
 ctx.document.getElementById=id=>fields[id]||null;
 const alerts=[];ctx.portalAlert=m=>alerts.push(m);
 run("ccRegisteredStatusFields()");
 assert.equal(run("ccFinishInput()"),false);assert.equal(run("draft.dirty"),false);
 fields['cc-registered-to'].value='2026-11-24';fields['cc-registered-to'].validity.valid=true;
 assert.equal(run("ccFinishInput()"),true,JSON.stringify(alerts));
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].rescheduled_to"),'2026-11-24');
 assert.equal(run("draft.payloads.s1.events['2026-11-24'].rescheduled_from"),'2026-11-23');
 assert.equal(alerts.length,1);
});
test('registered makeup cannot simultaneously be the destination of a reschedule',()=>{
 const {run}=setupUnified();
 run("ctx.lessons.push({id:'registered',student_id:'s1',lesson_date:'2026-11-23',calendar_status:'done'});draft.payloads.s1.events={'2026-11-16':{status:'owed'},'2026-11-23':{status:'done',rescheduled_from:'2026-11-20'}}");
 assert.throws(()=>run("ccStageRegisteredStatus(ctx,draft,'2026-11-23','done','2026-11-16')"),/reagendada/);
 assert.equal(run("draft.payloads.s1.events['2026-11-23'].rescheduled_from"),'2026-11-20');
});
