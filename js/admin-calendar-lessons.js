/* Calendar lesson drafts are scoped to the calendar and selected date. */
const ccLessonDrafts=new Map();
function inferQuickResourceType(fileName){
  const normalizedName = (fileName || '').trim();
  // Prioriza os padrões de nome, independentemente da extensão.
  if (/report\s*-\s*class/i.test(normalizedName)) return 'rep';
  if (/^\d+/.test(normalizedName)) return 'ppt';
  const extension = (normalizedName.split('.').pop() || '').toLowerCase();
  if (['ppt', 'pptx', 'odp'].includes(extension)) return 'ppt';
  if (['doc', 'docx', 'odt', 'xls', 'xlsx'].includes(extension)) return 'ex';
  return 'pdf';
}
const ccMaterialLabels={ppt:"Slides",ex:"Exercícios",rep:"Relatório de desempenho",pdf:"PDF"};
function ccLessonAttr(value){return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function ccLessonMap(ctx){if(!ccLessonDrafts.has(ctx.key))ccLessonDrafts.set(ctx.key,new Map());return ccLessonDrafts.get(ctx.key);}
function ccCollectiveRows(ctx){
 if(!ctx.group)return ctx.lessons;
 const ids=ctx.members.map(s=>s.id), legacy=new Map();
 for(const l of ctx.lessons.filter(l=>!l.group_id&&l.lesson_date)){
  const key=JSON.stringify([l.lesson_date,l.title,l.topic||'']);(legacy.get(key)||legacy.set(key,[]).get(key)).push(l);
 }
 return [...ctx.lessons.filter(l=>l.group_id===ctx.group.id),...[...legacy.values()].filter(rows=>ids.every(id=>rows.some(l=>l.student_id===id))).flat()];
}
function ccLessonNumber(ctx,date){
 const map=ccLessonMap(ctx),rows=ccCollectiveRows(ctx).filter(l=>!map.get(l.lesson_date)?.deleteIds),dates=ctx.group?[...new Set(rows.map(l=>map.get(l.lesson_date)?.newDate||l.lesson_date).filter(Boolean))]:rows.map(l=>map.get(l.lesson_date)?.newDate||l.lesson_date||l.created_at?.slice(0,10)).filter(Boolean);
 const checkpoint=window.PortalYearEnd?.checkpointFor(ctx),cutoff=checkpoint?.cutoff||'';
 const staged=[...map.keys()].filter(v=>v>=cutoff&&v<date&&!dates.includes(v)&&!map.get(v)?.deleteIds&&!map.get(v)?.newDate);
 return 'Class #'+((checkpoint?.last_number||0)+dates.filter(v=>v>=cutoff&&v<date).length+staged.length+1);
}
function ccNextLessonDate(ctx,d,today=adminToday().date){
 const cutoff=window.PortalYearEnd?.checkpointFor(ctx)?.cutoff||'';
 const model=ccModel(ctx,d),rows=ccCollectiveRows(ctx),registered=new Set(rows.map(l=>l.lesson_date));
 const pending=Object.keys(ctx.group?d.schedule.events:model.events).filter(date=>date>=cutoff&&date<=today&&!registered.has(date)&&ccDateState(ctx,d,date).status==='done').sort();
 if(pending.length)return pending[0];
 const last=rows.map(l=>l.lesson_date).filter(Boolean).sort().at(-1);
 let date=last?ccNextDate(last):model.start||today;
 if(model.start&&date<model.start)date=model.start;
 if(date<cutoff)date=cutoff;
 for(let i=0;i<730&&(!model.end||date<=model.end);i++,date=ccNextDate(date)){
  const state=ccDateState(ctx,d,date);
  if(!registered.has(date)&&['planned','done'].includes(state.status)&& (ctx.group||!ccGroupForDate(ctx.members[0].id,date)))return date;
 }
 return today<cutoff?cutoff:today;
}
function ccSelectLessonDate(input){const value=input.value;if(/^\d{4}-\d{2}-\d{2}$/.test(value))ccJump(value);}
function ccOpenSuggested(){
 const ctx=ccContext(),d=ccDraft(ctx);if(!d)return;
 ccJump(ccNextLessonDate(ctx,d));
}
function ccLessonRows(ctx,date){
 const rows=ctx.lessons.filter(l=>l.lesson_date===date);
 if(!ctx.group)return rows.filter(l=>!l.group_id);
 const explicit=rows.filter(l=>l.group_id===ctx.group.id);
 if(explicit.length)return explicit;
 // Legacy collective records may be edited only if there is exactly one matching record per member.
 const legacy=rows.filter(l=>!l.group_id&&ctx.members.some(m=>m.id===l.student_id));
 return legacy.length===ctx.members.length&&ctx.members.every(m=>legacy.filter(l=>l.student_id===m.id).length===1)&&new Set(legacy.map(l=>JSON.stringify([l.title,l.topic||'']))).size===1?legacy:[];
}
function ccLessonCanManage(ctx,date){
 const rows=ccLessonRows(ctx,date);
 return rows.length>0&&!rows.some(l=>l.archived_year!=null)&&new Set(rows.map(l=>l.student_id)).size===rows.length&&rows.every(l=>l.id);
}
function ccEditRegisteredLesson(){
 const d=ccDraft();if(!d)return;
 d.editLessonDate=ccSelected;ccEditor();
 const el=document.getElementById('cc-lesson-title');if(!el)return;
 el.focus();el.scrollIntoView({block:'nearest'});
}
function ccCloseRegisteredLesson(){
 const d=ccDraft();if(!d||!ccFinishInput())return;
 d.editLessonDate='';ccEditor();
}
function ccCalendarMaterialAction(button,action){
 const path=button.dataset.path;
 if(!path)return;
 if(action==='preview'&&typeof previewFile==='function')previewFile(path);
 if(action==='download'&&typeof downloadLessonResource==='function')downloadLessonResource(path,button.dataset.filename);
}
function ccLessonConsultation(ctx,date,existing,manage=true,materialManage=manage){
 if(!existing.length)return '';
 const draft=ccLessonMap(ctx).get(date),first=existing[0],topic=draft?.topic??first.topic??'',title=draft?.automatic?ccLessonNumber(ctx,draft.newDate||date):draft?.title??first.title??'';
 const seen=new Set(),resources=[];
 for(const l of existing)for(const r of l.resources||[]){
  const collective=Boolean(ctx.group&&l.group_id===ctx.group.id&&r.type!=='rep'&&r.file_path?.startsWith('turmas/'));
  const personal=ctx.group&&!collective,recipient=personal?(ctx.members.find(s=>s.id===l.student_id)?.full_name||'Aluno'):'';
  const key=collective?JSON.stringify([r.type,r.file_path]):r.id;
  if(seen.has(key))continue;seen.add(key);
  const name=typeof materialDisplayName==='function'?materialDisplayName(r):r.name;
  const downloadRecipient=collective?ctx.group.name:ctx.members.find(s=>s.id===l.student_id)?.full_name;
  const downloadFilename=typeof BulkMaterials!=='undefined'?BulkMaterials.lessonMaterialFilename(l,r,downloadRecipient):'';
  const actions=r.file_path?(typeof previewFile==='function'&&/\.pdf$/i.test(r.file_path)?'<button type="button" class="resource-action" data-path="'+ccLessonAttr(r.file_path)+'" onclick="ccCalendarMaterialAction(this,&quot;preview&quot;)">Visualizar</button>':'')+(typeof downloadLessonResource==='function'?'<button type="button" class="resource-action" data-path="'+ccLessonAttr(r.file_path)+'" data-filename="'+ccLessonAttr(downloadFilename)+'" onclick="ccCalendarMaterialAction(this,&quot;download&quot;)">Baixar</button>':''):'';
  const editable=materialManage&&l.archived_year==null&&r.file_path&&r.id;
  const controls=editable?'<button type="button" class="btn-ghost" data-material-id="'+ccLessonAttr(r.id)+'" onclick="ccManageMaterial(this,&quot;edit&quot;)">Editar</button><button type="button" class="resource-action cc-danger-action" data-material-id="'+ccLessonAttr(r.id)+'" onclick="ccManageMaterial(this,&quot;delete&quot;)">Excluir</button>':'';
  resources.push('<div class="cc-material-card"><div class="cc-material-info"><small>'+ccEsc(ccMaterialLabels[r.type]||'Material')+(recipient?' · '+ccEsc(recipient):collective?' · Compartilhado com a turma':'')+'</small><strong>'+ccEsc(name)+'</strong></div><div class="cc-material-actions">'+actions+controls+'</div><div data-material-editor hidden></div></div>');
 }
 for(const r of draft?.files||[])resources.push('<div class="cc-material-card"><div class="cc-material-info"><small>Arquivo no rascunho · '+ccEsc(ccMaterialLabels[r.type]||'Material')+'</small><strong>'+ccEsc(r.file.name)+'</strong></div></div>');
 return '<div class="cc-lesson-consultation"><div class="cc-lesson-header"><div class="cc-lesson-summary"><h3>'+ccEsc(topic||'Tema não cadastrado')+'</h3><p>'+ccEsc(title)+'</p>'+(draft?.newDate?'<p>Nova data: <strong>'+ccEsc(formatDate(draft.newDate))+'</strong> (ao salvar)</p>':'')+(draft?'<small class="cc-pending-label">Alterações não salvas</small>':'')+'</div>'+(manage?'<div class="cc-lesson-actions"><button type="button" class="btn-ghost" onclick="ccEditRegisteredLesson()">Editar aula</button><button type="button" class="resource-action cc-danger-action" onclick="ccStageLessonDelete()">Excluir aula</button></div>':'')+'</div>'+((draft?.grammar??first.grammar_content)?'<p><strong>Conteúdo gramatical:</strong> '+ccEsc(draft?.grammar??first.grammar_content)+'</p>':'')+'<h4>Materiais da aula</h4>'+(resources.length?'<div class="cc-material-list">'+resources.join('')+'</div>':'<p class="small-note">Nenhum material cadastrado.</p>')+(manage?(window.PortalReportAdmin?.buttons(existing,ctx)||''):'')+'</div>';
}
let ccMaterialBusy=false;
async function ccManageMaterial(button,mode){
 if(ccMaterialBusy||ccSaving||!window.PortalCalendarMaterials)return;
 const ctx=ccContext(),date=ccSelected;if(!ctx||window.PortalYearEnd?.closedContext(ctx,date))return;
 const lesson=ctx.lessons.find(l=>l.lesson_date===date&&l.archived_year==null&&(l.resources||[]).some(r=>r.id===button.dataset.materialId));
 const anchor=lesson?.resources.find(r=>r.id===button.dataset.materialId);
 if(!anchor?.file_path||ccPendingLessonDeletion(ctx,date))return;
 const scope={date,groupId:ctx.group&&lesson.group_id===ctx.group.id?ctx.group.id:null,studentId:lesson.student_id};
 const collective=PortalCalendarMaterials.shared(scope.groupId,anchor);
 const target=button.closest('.cc-material-card')?.querySelector('[data-material-editor]');
 if(!target)return;
 const contextKey=ctx.key;
 const sameView=()=>ccContext()?.key===contextKey&&ccSelected===date;
 let expected;
 ccMaterialBusy=true;button.disabled=true;
 try{expected=await PortalCalendarMaterials.readTargets(sb,anchor,scope);}
 catch(e){portalAlert(e.message||'Não foi possível consultar os vínculos.');return;}
 finally{ccMaterialBusy=false;button.disabled=false;}
 if(!sameView()||!target.isConnected)return;
 const scopeText=collective?'todos os '+expected.length+' vínculo(s) deste material na aula da turma':'somente o material deste aluno; os demais não serão alterados';
 target.hidden=false;
 target.innerHTML=mode==='edit'?'<div class="box"><p class="small-note">Alteração para '+ccEsc(scopeText)+'.</p><label>Nome do material<input data-material-name value="'+ccLessonAttr(anchor.name||'')+'"></label><label>Substituir arquivo (opcional)<input type="file" data-material-file></label><div class="row"><button type="button" class="btn-dark-sm" data-material-save>Salvar material</button><button type="button" class="btn-ghost" data-material-cancel>Cancelar</button></div><p role="status" data-material-feedback></p></div>':'<div class="box"><p>Excluir '+ccEsc(scopeText)+'?</p><p class="small-note">O arquivo físico só será removido se não houver outros vínculos.</p><div class="row"><button type="button" class="btn-ghost ye-danger" data-material-save>Confirmar exclusão</button><button type="button" class="btn-ghost" data-material-cancel>Cancelar</button></div><p role="status" data-material-feedback></p></div>';
 target.querySelector('[data-material-cancel]').onclick=()=>{target.hidden=true;target.replaceChildren();};
 target.querySelector('[data-material-save]').onclick=async()=>{
  if(ccMaterialBusy||ccSaving||!sameView()||ccPendingLessonDeletion(ctx,date))return;
  const name=target.querySelector('[data-material-name]')?.value.trim(),file=target.querySelector('[data-material-file]')?.files[0],feedback=target.querySelector('[data-material-feedback]');
  if(mode==='edit'&&!name){feedback.textContent='Informe o nome do material.';return;}
  if(!await portalConfirm((mode==='edit'?'Salvar alteração para ':'Excluir ')+scopeText+'? A alteração é imediata, independente de Salvar calendário.'))return;
  if(!sameView()||ccMaterialBusy||ccSaving)return;
  ccMaterialBusy=true;target.querySelectorAll('button,input').forEach(el=>el.disabled=true);feedback.textContent='Processando…';
  try{
   await PortalCalendarMaterials.change(sb,anchor,scope,expected,{mode,name,file});
   await PortalYearEnd.flushDeletedFiles({silent:true});
   window.PortalMaterialIntegrity?.invalidate();
   await tgLoad();
   if(currentView==='student'&&currentStudent?.id)await loadLessonsFor(currentStudent.id);
   if(sameView())ccEditor();
  }catch(e){
   if(target.isConnected){feedback.textContent=e.message||'Não foi possível concluir. Confira os materiais antes de repetir.';target.querySelectorAll('button,input').forEach(el=>el.disabled=false);}
  }finally{ccMaterialBusy=false;}
 };
}
function ccLessonDeletionEntries(ctx){return [...ccLessonMap(ctx).values()].filter(e=>e.deleteIds);}
function ccPendingLessonDeletion(ctx,date){return Boolean(ccLessonMap(ctx).get(date)?.deleteIds);}
// Use the same link/conflict checks as calendar deletion, but ignore only the explicitly selected lesson IDs.
// Work on a copy: undo and failed saves leave unrelated calendar changes intact.
function ccProjectLessonDeletions(ctx,d){
 const entries=ccLessonDeletionEntries(ctx);
 if(!entries.length)return d;
 const gone=new Set(entries.flatMap(e=>e.deleteIds)),remaining={...ctx,lessons:ctx.lessons.filter(l=>!gone.has(l.id))};
 const next={...d,payloads:ccClone(d.payloads),schedule:d.schedule?ccClone(d.schedule):null};
 for(const entry of entries){
  ccDeleteDate(remaining,next,entry.date);
  for(const member of ctx.members)next.payloads[member.id].events[entry.date]={skip:true,...(ctx.group?{group_id:ctx.group.id}:{})};
  if(ctx.group)next.schedule.events[entry.date]={skip:true};
 }
 return next;
}
async function ccStageLessonDelete(){
 if(ccSaving)return;
 const ctx=ccContext(),d=ccDraft(ctx),date=ccSelected;
 if(!d||!ccLessonCanManage(ctx,date))return;
 const rows=ccLessonRows(ctx,date),map=ccLessonMap(ctx);
 if(!await portalConfirm('Marcar esta aula e seus materiais para exclusão'+(ctx.group?' de todos os integrantes cadastrados':'')+'? A exclusão só será efetivada ao salvar o calendário. O evento também será removido do calendário.'))return;
 const previous=map.get(date);
 map.set(date,{date,deleteIds:rows.map(l=>l.id).sort(),previous});
 try{ccProjectLessonDeletions(ctx,d);}catch(error){if(previous)map.set(date,previous);else map.delete(date);portalAlert(error.message);return;}
 ccMarkDirty(ctx,d);ccRefreshGrid();ccEditor();
}
function ccUndoLessonDelete(){
 if(ccSaving)return;
 const ctx=ccContext(),d=ccDraft(ctx),map=ccLessonMap(ctx),entry=map.get(ccSelected);
 if(!entry?.deleteIds)return;
 if(entry.previous)map.set(ccSelected,entry.previous);else map.delete(ccSelected);
 ccMarkDirty(ctx,d);ccRefreshGrid();ccEditor();
}
// Correct the calendar classification without recreating the registered lesson or its materials.
function ccRegisteredReplacementAvailable(ctx,d,date,original){
 if(ctx.group&&ccGroupBase(ctx,d,original).status==='absent')return false;
 return ctx.members.every(s=>{
  const x=d.payloads[s.id],source=x.events[original],ls=ccDraftReplacementLessons(ctx,d,s.id);
  if(ctx.group&&(!source||source.group_id!==ctx.group.id||!ccAbsent(source.status)))return false;
  return ccReplacementAvailable(x,original,date,ls,!!ctx.group);
 });
}
function ccRegisteredReplacementFields(ctx,d,date,state){
 const original=state.event?.original||'',candidates=Object.keys(d.payloads[ctx.members[0].id].events).filter(from=>ccRegisteredReplacementAvailable(ctx,d,date,from)).sort().reverse();
 if(original&&!candidates.includes(original))candidates.unshift(original);
 const selected=original&&['done','planned'].includes(state.status)?'replacement_'+state.status:state.status;
 const options=[...Object.entries(ccStatus).map(([k,v])=>[k,k==='rescheduled'?'Reagendar para...':v]),['replacement_done','Reposição realizada'],['replacement_planned','Reposição agendada']];
 return (!ctx.group&&!state.event?.original&&!state.event?.rescheduled_from?'<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="cc-registered-extra" style="width:auto" '+(state.event?.extra===true?'checked':'')+' onchange="ccChangeRegisteredStatus()"> Aula extra</label>':'')+'<label>Status da aula<select id="cc-registered-status" onchange="ccRegisteredStatusFields()">'+options.map(([k,v])=>'<option value="'+k+'" '+(k===selected?'selected':'')+'>'+ccEsc(v)+'</option>').join('')+'</select></label><div id="cc-registered-source" '+(!String(selected).startsWith('replacement_')?'hidden':'')+'><label>Reposição referente a<select id="cc-registered-original" onchange="ccRegisteredSourceChanged()"><option value="">Selecione a falta original</option>'+candidates.map(from=>'<option value="'+from+'" '+(from===original?'selected':'')+'>'+ccEsc(formatDate(from))+'</option>').join('')+'</select></label>'+(!candidates.length?'<p class="small-note">Nenhuma falta com reposição disponível para esta data.</p>':'')+'</div><div id="cc-registered-move" '+(selected!=='rescheduled'?'hidden':'')+'><label>Nova data<input type="date" id="cc-registered-to" min="1900-01-01" max="9999-12-31" value="'+ccLessonAttr(state.event?.rescheduled_to||'')+'"></label></div><button type="button" class="btn-ghost" onclick="ccChangeRegisteredStatus()">Aplicar status</button><p class="small-note">O registro e os materiais permanecem intactos. Confirme tudo em Salvar calendário.'+(ctx.group?' A reposição coletiva exige falta de todos os integrantes.':'')+'</p>';
}
function ccRegisteredStatusFields(){
 const input=document.getElementById('cc-registered-status'),status=input.value;
 input.dataset.pending='true';
 document.getElementById('cc-registered-source').hidden=!status.startsWith('replacement_');
 document.getElementById('cc-registered-move').hidden=status!=='rescheduled';
 if(!status.startsWith('replacement_')&&status!=='rescheduled')ccChangeRegisteredStatus();
 else ccUpdateToolbar(ccDraft());
}
function ccRegisteredInputPending(){return document.getElementById('cc-registered-status')?.dataset?.pending==='true';}
function ccRegisteredSourceChanged(){
 const input=document.getElementById('cc-registered-status');
 if(!input?.value.startsWith('replacement_'))return;
 input.dataset.pending='true';
 if(document.getElementById('cc-registered-original').value)ccChangeRegisteredStatus();
 else ccUpdateToolbar(ccDraft());
}
function ccStageRegisteredStatus(ctx,d,date,status,original='',to='',extra=undefined){
 if(!ccLessonCanManage(ctx,date)||!Object.hasOwn(ccStatus,status))throw Error('Aula ou status inválido.');
 const state=ccDateState(ctx,d,date),rows=ccLessonRows(ctx,date),registered=new Set(rows.map(l=>l.student_id)),next={...d,payloads:ccClone(d.payloads),schedule:d.schedule?ccClone(d.schedule):null};
 if(!ctx.group&&ccGroupForDate(ctx.members[0].id,date))throw Error('Gerencie esta aula no calendário da turma.');
 if(ctx.lessons.some(l=>l.lesson_date===date&&!rows.some(r=>r.id===l.id)))throw Error('Existe outro registro nesta data; atualize o calendário.');
 if(status==='absent'&&state.event?.original)original=state.event.original;
 if(original&&state.event?.rescheduled_from)throw Error('Uma aula reagendada não pode ser vinculada como reposição.');
 if(original&&(!['done','planned','absent'].includes(status)||!ccRegisteredReplacementAvailable(ctx,d,date,original)))throw Error('Reposição indisponível. Verifique a falta de origem.');
 const previousTo=state.event?.rescheduled_to;
 if(status==='rescheduled'){
  if(state.event?.original)throw Error('Desvincule a reposição antes de reagendar esta aula.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(to)||to<'1900-01-01'||to===date)throw Error('Escolha uma nova data válida.');
  if(to!==previousTo)ccDestinationFree(ctx,d,to);
  if(state.event?.rescheduled_from)throw Error('Esta aula já é destino de um reagendamento. Corrija o reagendamento original.');
 }
 for(const member of ctx.members){
  const x=next.payloads[member.id],old=x.events[date]||{};
  if(ctx.group&&x.events[date]&&!ccLegacyGroupRow(ctx,d,member.id,date))throw Error('Há um registro individual independente nesta data.');
  if((ctx.group&&status==='absent'||!['absent','owed','teacher'].includes(status))&&Object.entries(x.events).some(([day,e])=>day!==date&&e.original===date&&!e.skip))throw Error('Corrija a reposição vinculada antes de alterar a falta original.');
  if(previousTo&&previousTo!==to){
   if(ccRegistered(ctx,member.id,previousTo))throw Error('O destino do reagendamento já tem aula cadastrada.');
   if(x.events[previousTo]?.rescheduled_from===date){if(ccIsHabitual(x,previousTo))x.events[previousTo]={skip:true};else delete x.events[previousTo];}
  }
 }
 const shared={...ccSharedFields(state.event),status,time:state.event?.time||ccSchedule(ccModel(ctx,d),date).time};
 if(!ctx.group&&extra!==undefined){if(extra&&original)throw Error('Uma aula extra não pode ser vinculada a uma reposição.');if(extra)shared.extra=true;else delete shared.extra;}
 if(shared.extra&&original)throw Error('Uma aula extra não pode ser vinculada a uma reposição.');
 delete shared.skip;delete shared.original;delete shared.rescheduled_to;
 if(original)shared.original=original;
 if(status==='rescheduled')shared.rescheduled_to=to;
 if(ctx.group){
  next.schedule.events[date]=shared;
  if(previousTo&&previousTo!==to)delete next.schedule.events[previousTo];
  if(status==='rescheduled')next.schedule.events[to]={status:'planned',time:shared.time,rescheduled_from:date};
 }
 for(const member of ctx.members){
  const x=next.payloads[member.id],old=x.events[date]||{},row=state.rows.find(r=>r.id===member.id);
  const effective=ctx.group&&status==='done'&&!registered.has(member.id)&&ccAbsent(row.status)?'absent':status;
  const event={...old,...shared,status:effective,...(ctx.group?{group_id:ctx.group.id,group_status:status}:{})};
  delete event.skip;if(!shared.extra)delete event.extra;if(!original)delete event.original;if(status!=='rescheduled')delete event.rescheduled_to;
  if(ctx.group){delete event.attendance_override;if(effective==='absent'&&status==='done')event.attendance_override='absent';}
  x.events[date]=event;
  if(status==='rescheduled')x.events[to]={status:'planned',time:shared.time,rescheduled_from:date,...(shared.extra?{extra:true}:{}),...(ctx.group?{group_id:ctx.group.id,group_status:'planned'}:{})};
 }
 d.payloads=next.payloads;d.schedule=next.schedule;
 (d.registeredStatuses??={})[date]={date,ids:rows.map(l=>l.id).sort()};
}
function ccChangeRegisteredStatus(){
 if(ccSaving)return false;
 const ctx=ccContext(),d=ccDraft(ctx),date=ccSelected,input=document.getElementById('cc-registered-status');
 if(!d||!input)return false;
 const value=input.value,replacement=value.startsWith('replacement_'),status=replacement?value.slice(12):value,original=replacement?document.getElementById('cc-registered-original').value:'',target=document.getElementById('cc-registered-to');
 try{
  if(replacement&&!original)throw Error('Selecione a falta original.');
  if(status==='rescheduled'&&target?.validity&&!target.validity.valid)throw Error('Escolha uma nova data válida.');
  ccStageRegisteredStatus(ctx,d,date,status,original,status==='rescheduled'?target?.value:'',document.getElementById('cc-registered-extra')?.checked);
  delete input.dataset.pending;ccMarkDirty(ctx,d);ccRefreshGrid();ccEditor();return true;
 }catch(error){input.dataset.pending='true';ccUpdateToolbar(d);portalAlert(error.message);return false;}
}
function ccLessonForm(ctx,d,date,state){
 const existing=ccLessonRows(ctx,date);
 if(!ctx.group){
  const group=ccGroupForDate(ctx.members[0].id,date);
  if(group&&(!existing.length||ccLessonRows({group,members:group.members.map(id=>({id})),lessons:group.calendarLessons||[]},date).some(l=>existing.some(r=>r.id===l.id))))return '';
 }
 if(ctx.group&&!existing.length&&state.real)return '<p class="small-note">Registro histórico individual. Abra o perfil do integrante para consultar os materiais.</p>';
 if(!existing.length&&!(state.status==='done'||(ctx.group&&state.rows.some(r=>r.status==='done'))))return '';
 if(existing.length&&!ccLessonCanManage(ctx,date))return '<p class="small-note">Há registros ambíguos nesta data. A edição em lote foi bloqueada para proteger os materiais.</p>';
 const deletion=ccLessonMap(ctx).get(date);
 if(deletion?.deleteIds)return '<section class="box cc-lesson-form"><h3>Exclusão de aula pendente</h3><p>Esta aula, seus materiais e o evento serão removidos ao salvar o calendário.</p><button type="button" class="btn-ghost" onclick="ccUndoLessonDelete()">Desfazer exclusão</button></section>';
 const draft=ccLessonMap(ctx).get(date),first=existing[0],automatic=draft?.automatic??(first?first.title_automatic??/^(Class|Aula)\s*#?\s*\d+$/i.test(first.title):true);
 const value=draft?.title??(automatic?ccLessonNumber(ctx,date):first?.title||'');
 const topic=draft?.topic??first?.topic??'',grammar=draft?.grammar??first?.grammar_content??'';
 const targets=existing.length?existing.map(l=>l.student_id):state.rows.filter(r=>r.status==='done').map(r=>r.id);
 const resourceHtml=existing.length&&d.editLessonDate===date?ccLessonConsultation(ctx,date,existing,false,true):'';
 const editing=existing.length&&d.editLessonDate===date;
 return '<section class="box cc-lesson-form" id="cc-lesson-form">'+(existing.length&&!editing?ccLessonConsultation(ctx,date,existing):'')+'<div id="cc-lesson-edit-fields" '+(existing.length&&!editing?'hidden':'')+'><div class="cc-lesson-edit-heading"><h3>'+(existing.length?'Editar aula':'Cadastrar aula')+'</h3>'+(existing.length?'<button type="button" class="btn-ghost" onclick="ccCloseRegisteredLesson()">Concluir edição</button>':'')+'</div><p class="small-note">A numeração acompanha a ordem das datas. Materiais são opcionais; salve todas as alterações pelo botão Salvar calendário.</p><label>Título da aula<input id="cc-lesson-title" value="'+ccLessonAttr(value)+'" oninput="ccLessonTitleEdit()"></label><label class="cc-lesson-number-toggle"><input type="checkbox" id="cc-lesson-auto" '+(automatic?'checked':'')+' onchange="ccLessonAuto()"><span>Numeração automática</span></label><label>Tópico da aula<input id="cc-lesson-topic" value="'+ccLessonAttr(topic)+'" oninput="ccCaptureLesson()"></label><label>Conteúdo gramatical<input id="cc-lesson-grammar" maxlength="500" value="'+ccLessonAttr(grammar)+'" placeholder="Ex.: Present Perfect, conditionals" oninput="ccCaptureLesson()"></label>'+(existing.length?ccRegisteredReplacementFields(ctx,d,date,state)+'<label>Data da aula<input type="date" id="cc-lesson-date" value="'+ccLessonAttr(draft?.newDate||date)+'" onchange="ccChangeRegisteredDate(this)"></label><p class="small-note">A aula e seus materiais serão movidos para a nova data ao salvar o calendário.</p>':'<p>Data da aula: <strong>'+ccEsc(formatDate(date))+'</strong> · Para cadastrar em outra data, use o seletor acima ou clique no calendário.</p>')+resourceHtml+
 (!existing.length&&typeof crmImportLessonPlan==='function'?'<div class="cc-plan-import"><button type="button" class="btn-ghost" onclick="crmImportLessonPlan(this)">Usar planejamento semanal</button><span class="small-note">Carrega o tema e os materiais privados no rascunho.</span></div>':'')+
 ('<div class="cc-plan-import"><button type="button" class="btn-ghost" onclick="crmCalendarLibrary(this)">Buscar no banco de aulas</button><div id="cc-library-picker" hidden></div></div>')+
 '<div class="cc-material-drop" id="cc-material-drop" ondragover="ccFileDrag(event,true)" ondragleave="ccFileDrag(event,false)" ondrop="ccFileDrop(event)"><strong>Arraste e solte os materiais aqui</strong><p class="small-note">Identificamos automaticamente o tipo pelo nome e pela extensão, seguindo a regra atual.</p><input type="file" id="cc-lesson-upload" multiple hidden onchange="ccCaptureFiles(this)"><button type="button" class="btn-ghost" onclick="document.getElementById(&quot;cc-lesson-upload&quot;).click()">+ Adicionar arquivos</button></div>'+
 (ctx.group?'<p class="small-note">Slides compartilhados e exercícios são enviados aos presentes. Para cada relatório de desempenho, escolha o integrante: <strong>'+targets.map(id=>ccEsc(ctx.members.find(s=>s.id===id)?.full_name||id)).join(' · ')+'</strong>.</p>':'')+
 '<div id="cc-lesson-files">'+ccLessonFilesHtml(draft,ctx,targets)+'</div><p class="small-note">Os arquivos e os dados da aula entram automaticamente no rascunho. Você pode trocar de data e salvar tudo de uma vez em <strong>Salvar calendário</strong>.</p></div></section>';
}
function ccLessonTargets(ctx,d,date){
 const existing=ccLessonRows(ctx,date);
 return existing.length?existing.map(l=>l.student_id):ccDateState(ctx,d,date).rows.filter(r=>r.status==='done').map(r=>r.id);
}
function ccLessonFilesHtml(entry,ctx,targets){
 const files=entry?.files||[];
 if(!files.length)return '<p class="small-note">Nenhum arquivo selecionado.</p>';
 return files.map((r,i)=>'<div class="cc-material-row"><strong class="cc-material-name">'+ccEsc(r.file.name)+'</strong><label>Tipo do material<select aria-label="Tipo do arquivo '+ccLessonAttr(r.file.name)+'" onchange="ccChangeLessonFileType('+i+',this.value)">'+Object.entries(ccMaterialLabels).map(([type,label])=>'<option value="'+type+'" '+(r.type===type?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
 (ctx.group&&r.type==='rep'?'<label>Relatório exclusivo de<select aria-label="Destinatário do relatório '+ccLessonAttr(r.file.name)+'" onchange="ccChangeLessonRecipient('+i+',this.value)"><option value="">Selecione o aluno</option>'+targets.map(id=>'<option value="'+ccLessonAttr(id)+'" '+(r.student===id?'selected':'')+'>'+ccEsc(ctx.members.find(s=>s.id===id)?.full_name||id)+'</option>').join('')+'</select></label>':'')+
 '<button type="button" class="resource-action" onclick="ccRemoveLessonFile('+i+')">Remover</button></div>').join('');
}
function ccRenderLessonFiles(){
 const ctx=ccContext(),d=ccDraft(ctx),box=document.getElementById('cc-lesson-files');
 if(box&&d)box.innerHTML=ccLessonFilesHtml(ccLessonMap(ctx).get(ccSelected),ctx,ccLessonTargets(ctx,d,ccSelected));
}
function ccFileDrag(event,active){event.preventDefault();event.currentTarget.classList.toggle('is-dragging',active);}
function ccFileDrop(event){ccFileDrag(event,false);ccAddLessonFiles(event.dataTransfer?.files);}
function ccAddLessonFiles(files){
 if(!files?.length||ccSaving)return;
 ccCaptureLesson();const entry=ccLessonMap(ccContext()).get(ccSelected);if(!entry)return;
 for(const file of files)entry.files.push({file,type:inferQuickResourceType(file.name),student:null});
 ccRenderLessonFiles();
}
function ccCaptureFiles(input){ccAddLessonFiles(input.files);input.value='';}
function ccChangeLessonFileType(index,type){
 if(ccSaving||!Object.hasOwn(ccMaterialLabels,type))return;
 const r=ccLessonMap(ccContext()).get(ccSelected)?.files[index];if(!r)return;
 if(r.type!==type){r.type=type;r.student=null;delete r.path;}
 ccRenderLessonFiles();
}
function ccChangeLessonRecipient(index,id){
 if(ccSaving)return;
 const ctx=ccContext(),d=ccDraft(ctx),r=ccLessonMap(ctx).get(ccSelected)?.files[index];
 if(!r||r.type!=='rep'||!ctx.group)return;
 if(r.student!==id){r.student=ccLessonTargets(ctx,d,ccSelected).includes(id)?id:null;delete r.path;}
 ccRenderLessonFiles();
}

function ccCaptureLesson(){
 if(ccSaving)return;
 const ctx=ccContext(),d=ccDraft(ctx),title=document.getElementById('cc-lesson-title');if(!d||!title)return;
 const map=ccLessonMap(ctx),old=map.get(ccSelected)||{files:[]},grammar=document.getElementById('cc-lesson-grammar');
 map.set(ccSelected,{...old,date:ccSelected,automatic:document.getElementById('cc-lesson-auto').checked,title:title.value.trim(),topic:document.getElementById('cc-lesson-topic').value.trim(),...(grammar?{grammar:grammar.value.trim()}:{})});
 ccMarkDirty(ctx,d);
}
function ccPendingMoveLabel(ctx,date){const entry=ccLessonMoveEntries(ctx).find(e=>e.date===date||e.newDate===date);return entry?(entry.date===date?'Alteração de data → '+formatDate(entry.newDate):'Aula a transferir de '+formatDate(entry.date)):'';}
function ccLessonMoveEntries(ctx){return [...ccLessonMap(ctx).values()].filter(e=>e.newDate&&e.newDate!==e.date&&!e.deleteIds);}
function ccProjectLessonMoves(ctx,d){
 const entries=ccLessonMoveEntries(ctx);
 if(!entries.length)return d;
 const next={...d,payloads:ccClone(d.payloads),schedule:d.schedule?ccClone(d.schedule):null};
 const destinations=new Set();
 for(const entry of entries){
  const from=entry.date,to=entry.newDate,rows=ccLessonRows(ctx,from),ids=new Set(rows.map(l=>l.student_id));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(to)||!ccLessonCanManage(ctx,from))throw Error('Data ou aula inválida.');
  if(destinations.has(to)||ccLessonMap(ctx).has(to)||ctx.lessons.some(l=>l.lesson_date===to))throw Error('Já há uma aula ou rascunho na nova data.');
  destinations.add(to);ccCanEditDate(ctx,next,to);
  const prior=ccDateState(ctx,next,from);
  if(prior.status!=='done')throw Error('Para corrigir a data de uma aula não realizada, altere o status para Realizada primeiro ou use Reagendar para.');
  for(const member of ctx.members){
   const x=next.payloads[member.id],old=x.events[from]||{},target=x.events[to];
   if(target&&!target.skip&&!['holiday','break'].includes(target.status))throw Error('Já há um registro na nova data.');
   if(old.rescheduled_to||Object.entries(x.events).some(([day,e])=>day!==from&&e.original===from&&!e.skip))throw Error('Há uma aula vinculada à data original. Resolva o vínculo antes de mover.');
   if(old.original&&old.original>=to)throw Error('A reposição deve ocorrer depois da falta original.');
   if(old.rescheduled_from&&x.events[old.rescheduled_from]?.rescheduled_to!==from)throw Error('Vínculo de reagendamento inválido.');
   if(old.rescheduled_from&&old.rescheduled_from>=to)throw Error('A nova data deve ser posterior ao reagendamento original.');
  }
  for(const member of ctx.members){
   const x=next.payloads[member.id],old=x.events[from]||{},row=prior.rows.find(r=>r.id===member.id);
   const status=ids.has(member.id)?'done':ccAbsent(row.status)?'absent':row.status==='done'?'done':'planned';
   const group=ctx.group?{group_id:ctx.group.id,group_status:'done',...(status!=='done'?{attendance_override:status==='absent'?'absent':undefined}:{})}:{};
   x.events[to]={...ccSharedFields(prior.event),...ccSharedFields(old),status,time:old.time||prior.event?.time||row.time,...group};delete x.events[to].skip;delete x.events[to].rescheduled_to;
   if(old.rescheduled_from)x.events[old.rescheduled_from].rescheduled_to=to;
   x.events[from]={skip:true,...(ctx.group?{group_id:ctx.group.id}:{})};
  }
  if(ctx.group){
   const shared={...ccSharedFields(prior.base),status:'done'};delete shared.skip;delete shared.rescheduled_to;
   if(shared.rescheduled_from&&next.schedule.events[shared.rescheduled_from])next.schedule.events[shared.rescheduled_from].rescheduled_to=to;
   next.schedule.events[from]={skip:true};next.schedule.events[to]=shared;
  }
 }
 return next;
}
function ccChangeRegisteredDate(input){
 if(ccSaving)return;
 const ctx=ccContext(),d=ccDraft(ctx),map=ccLessonMap(ctx),from=ccSelected,previous=map.get(from);
 ccCaptureLesson();const entry=map.get(from);
 if(!entry)return;
 if(input.value===from)delete entry.newDate;else entry.newDate=input.value;
 try{if(!input.value)throw Error('Informe uma data válida.');ccProjectLessonMoves(ctx,d);}
 catch(error){if(previous)map.set(from,previous);else map.delete(from);input.value=previous?.newDate||from;portalAlert(error.message);return;}
 if(entry.automatic){entry.title=ccLessonNumber(ctx,entry.newDate||from);document.getElementById('cc-lesson-title').value=entry.title;}
 ccMarkDirty(ctx,d);ccRefreshGrid();
}
function ccLessonTitleEdit(){document.getElementById('cc-lesson-auto').checked=false;ccCaptureLesson();}
function ccLessonAuto(){if(document.getElementById('cc-lesson-auto').checked)document.getElementById('cc-lesson-title').value=ccLessonNumber(ccContext(),document.getElementById('cc-lesson-date')?.value||ccSelected);ccCaptureLesson();}
function ccRemoveLessonFile(index){if(ccSaving)return;const entry=ccLessonMap(ccContext()).get(ccSelected);entry?.files.splice(index,1);ccRenderLessonFiles();}
function ccValidateLessonDrafts(ctx,d){
 ccProjectLessonDeletions(ctx,d);ccProjectLessonMoves(ctx,d);
 for(const entry of ccLessonMap(ctx).values()){
  const existing=ccLessonRows(ctx,entry.date),state=ccDateState(ctx,d,entry.date);
  if(entry.deleteIds){if(!ccLessonCanManage(ctx,entry.date)||JSON.stringify(existing.map(l=>l.id).sort())!==JSON.stringify(entry.deleteIds))throw Error('A aula mudou; recarregue o calendário.');continue;}
  if(!entry.automatic&&!entry.title)throw Error('Informe o título da aula de '+formatDate(entry.date));
  if(!existing.length&&!state.rows.some(r=>r.status==='done'))throw Error('Marque '+formatDate(entry.date)+' como Realizada ou descarte seu rascunho de materiais.');
  if(!existing.length&&ctx.group&&state.real)throw Error('Já há cadastro individual nesta data.');
  if(ctx.group&&entry.files.some(r=>r.type==='rep'&&!ccLessonTargets(ctx,d,entry.date).includes(r.student)))throw Error('Escolha um integrante presente para cada relatório em '+formatDate(entry.date)+'.');
 }
}
async function ccCheckLessonSchema(ctx){
 if(!ccLessonMap(ctx).size||typeof demoStates!=='undefined')return;
 const {error}=await sb.from('lessons').select('title_automatic,grammar_content').limit(1);
 if(error)throw Error('A migração de aulas e conteúdo gramatical ainda não está ativa. Use a página de teste isolado calendar-preview.html nesta prévia.');
}
async function ccFlushLessons(ctx,d){
 const map=ccLessonMap(ctx);if(!map.size)return;
 for(const [date,entry] of [...map].sort(([a],[b])=>a.localeCompare(b))){
  if(entry.deleteIds)throw Error('A exclusão deve ser confirmada junto com o calendário.');
  const existing=ccLessonRows(ctx,date),state=ccDateState(ctx,d,date),targets=existing.length?existing.map(l=>l.student_id):state.rows.filter(r=>r.status==='done').map(r=>r.id);
  const materials=await ccPrepareLessonMaterials(ctx,entry,targets);
  const {error}=await sb.rpc(Object.hasOwn(entry,'grammar')?'portal_calendar_lesson_save_with_grammar':'portal_calendar_lesson_save',{...(Object.hasOwn(entry,'grammar')?{p_grammar:entry.grammar}:{}),p_group:ctx.group?.id||null,p_student:ctx.group?null:ctx.members[0].id,p_date:date,p_title:entry.automatic?null:entry.title,p_topic:entry.topic,p_members:targets,p_materials:materials,p_edit:!!existing.length});
  if(error)throw error;
  map.delete(date);
 }
}
async function ccPrepareLessonMaterials(ctx,entry,targets){
 const materials=[];
  for(const r of entry.files){
   if(ctx.group&&r.type==='rep'&&!targets.includes(r.student))throw Error('Relatório sem destinatário válido.');
   const owner=ctx.group?(r.student||'turmas'):ctx.members[0].id;
   const path=r.path||owner+'/'+(ctx.group?.id||'calendar')+'/'+crypto.randomUUID()+'-'+r.file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
   if(!r.path){const {error}=await sb.storage.from('materiais').upload(path,r.file);if(error)throw error;r.path=path;}
   materials.push({path,type:r.type,name:r.file.name,student:ctx.group?r.student:null});
  }
 return materials;
}
// Search the stored lesson name and topic, not dates or unrelated materials.
function ccHistoryNormalize(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
}
function ccHistoryDates(ctx,query=''){
 const term=ccHistoryNormalize(query);
 const rows=ccCollectiveRows(ctx).filter(l=>l.lesson_date&&!ccPendingLessonDeletion(ctx,l.lesson_date));
 return [...new Set(rows.filter(l=>!term||[l.title,l.topic].some(value=>ccHistoryNormalize(value).includes(term))).map(l=>l.lesson_date))].sort().reverse();
}
function ccLessonHistory(){
 const ctx=ccContext();if(!ctx)return;
 const box=document.getElementById('cc-history');if(!box)return;
 box.hidden=!box.hidden;if(box.hidden)return;
 box.innerHTML='<h3>Histórico de aulas</h3>'+(!ctx.group&&!ctx.members[0].is_test_profile&&typeof notifyStudentAboutLesson==='function'?'<button class="btn-ghost" onclick="notifyStudentAboutLesson()">Enviar e-mail ao aluno</button>':'')+'<label for="cc-history-search">Buscar aula pelo nome<input type="search" id="cc-history-search" placeholder="Ex.: Conversation ou Class #12" autocomplete="off"></label><p id="cc-history-count" class="small-note" role="status" aria-live="polite"></p><div id="cc-history-results"></div>';
 const input=document.getElementById('cc-history-search'),count=document.getElementById('cc-history-count'),results=document.getElementById('cc-history-results');
 const render=()=>{
  const dates=ccHistoryDates(ctx,input.value);
  count.textContent=dates.length+' aula(s) encontrada(s)';
  results.innerHTML=dates.length?dates.map(date=>'<div class="resource-row"><div class="resource-info">'+ccPublishedDetails(ctx,date)+'<small>'+ccEsc(formatDate(date))+'</small></div><button class="btn-ghost" onclick="ccJump(&quot;'+date+'&quot;)">Abrir aula</button></div>').join(''):'<p class="small-note">'+(input.value.trim()?'Nenhuma aula encontrada com esse nome.':'Nenhuma aula cadastrada no histórico.')+'</p>';
 };
 input.addEventListener('input',render);render();
}
