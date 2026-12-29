(function(){
 'use strict';
 const P=window.PortalPerformance,E=P.esc;
 let current=null,dialog=null,busy=false,closing=false,request=0;
 const err=e=>portalAlert('Não foi possível concluir: '+(e.message||e));
 const fail=r=>{if(r.error)throw r.error;return r.data};
 const field=(label,value,path,lines=2)=>`<label>${E(label)}<textarea rows="${lines}" data-pr-field="${E(path)}">${E(value)}</textarea></label>`;
 const inp=(label,value,path)=>`<label>${E(label)}<input data-pr-field="${E(path)}" value="${E(value)}"></label>`;
 function button(text,action,index=''){return `<button type="button" class="btn-ghost" data-pr-admin="${action}" data-index="${index}">${text}</button>`}
 function assign(path,value){let parts=path.split('.'),obj=current.draft;for(const k of parts.slice(0,-1))obj=obj[k];obj[parts.at(-1)]=value;current.dirty=true}
 function ensure(){if(dialog)return;dialog=document.createElement('dialog');dialog.className='pr-editor-dialog';P.bindBackdrop(dialog,close);dialog.addEventListener('input',e=>{let el=e.target;if(el.dataset.prField){let val=el.value;if(el.dataset.prField.startsWith('assessment.'))val=val===''?null:Number(val);if(el.dataset.prField.endsWith('.examples'))val=val.split('\n').filter(Boolean);assign(el.dataset.prField,val)}});dialog.addEventListener('change',e=>{if(e.target.matches('[data-pr-import]'))importFile(e.target.files[0]);if(e.target.matches('[data-pr-mode]')){current.draft.review[Number(e.target.dataset.prMode)].mode=e.target.value;current.dirty=true;draw()}});dialog.addEventListener('click',e=>{const b=e.target.closest('[data-pr-admin]');if(b)act(b.dataset.prAdmin,Number(b.dataset.index))});dialog.addEventListener('cancel',e=>{e.preventDefault();close()});document.body.append(dialog)}
 async function close(){if(busy||closing)return;closing=true;try{if(current?.dirty&&!await portalConfirm('Fechar sem salvar as alterações locais?'))return;request++;dialog?.close();current=null}finally{closing=false}}
 function materialBook(m){const path=String(m.file_path||'')+' '+String(m.file_path_en||'');return Number(path.match(/(?:^|[\/ _-])V(\d+)\s*-\s*CH/i)?.[1])||null}
 async function open(lessonId){
  if(!P.enabled())return portalAlert('Ative a prévia da identidade 2027.');
  ensure();if(dialog.open)return;const seq=++request;current=null;dialog.innerHTML='<p>Carregando relatório…</p>';dialog.showModal();
  try{
   const [lesson,draft,published,materials]=await Promise.all([
    sb.from('lessons').select('id,student_id,title,topic,lesson_date,calendar_status,archived_year').eq('id',lessonId).single(),
    sb.from('performance_report_drafts').select('content,updated_at').eq('lesson_id',lessonId).maybeSingle(),
    sb.from('performance_reports').select('content,published_at').eq('lesson_id',lessonId).maybeSingle(),
    sb.from('grammar_materials').select('id,title,sublevel,file_path,file_path_en').order('title')
   ]).then(rows=>rows.map(fail));
   if(seq!==request)return;
   const awaitingValidation=!!draft?.content?._meta?.awaiting_validation;
   // Rascunho aguardando validação abre mesmo em aula arquivada/dispensada:
   // validar é justamente o trabalho pendente. Criar relatório novo continua restrito.
   if(!awaitingValidation&&(lesson.archived_year!=null||(lesson.calendar_status&&lesson.calendar_status!=='done')))throw Error('Selecione uma aula realizada e não arquivada.');
   const profile=(fail(await sb.from('profiles').select('full_name,email').eq('id',lesson.student_id).single())).full_name||'Aluno';
   if(seq!==request)return;
   current={lesson,profile,awaitingValidation,materials:materials.map(m=>({...m,book:materialBook(m)})).filter(m=>P.unitCode(m.title)),draft:structuredClone(draft?.content||published?.content||P.blank()),published:!!published,dirty:false,preview:false};
   draw();
  }catch(e){if(seq!==request)return;dialog.innerHTML='<h2>Relatório indisponível</h2><p>'+E(e.message||e)+'</p>'+button('Fechar','close');}
 }
 function draw(){if(!current)return;const {draft:d,lesson:l}=current;
  const heading=`<header class="pr-editor-head"><div><h2>Relatório de desempenho</h2><p>${E(current.profile)} · ${E(l.title)} · ${E(l.topic)} · ${E(l.lesson_date)}</p></div><div class="pr-header-actions">${current.preview?button('Imprimir / salvar PDF','print'):''}${button('Fechar','close')}</div></header>`;
  if(current.preview){try{const r=P.normalize(d,current.materials,{manual:true});dialog.innerHTML=heading+'<div class="pr-no-print">'+button('Voltar à edição','edit')+'</div>'+P.render(r,{preview:true})}catch(e){current.preview=false;err(e);draw()}return}
  const review=d.review.map((v,i)=>`<div class="pr-editor-item"><div class="pr-item"><strong>Review ${i+1}</strong>${button('Remover','remove-review',i)}</div><label>Tipo<select data-pr-mode="${i}"><option value="topic" ${v.mode==='topic'?'selected':''}>Reforço gramatical</option><option value="correction" ${v.mode==='correction'?'selected':''}>Correção específica</option></select></label>${inp('Topic',v.topic,'review.'+i+'.topic')}${v.mode==='correction'?field('What you said',v.original,'review.'+i+'.original')+field('Correction',v.correction,'review.'+i+'.correction'):field('Examples (one per line)',(v.examples||[]).join('\n'),'review.'+i+'.examples')}${field('Explanation',v.explanation,'review.'+i+'.explanation')}</div>`).join('');
  const vocab=d.vocabulary.map((v,i)=>`<div class="pr-editor-item"><div class="pr-item"><strong>Vocabulary ${i+1}</strong>${button('Remover','remove-vocabulary',i)}</div>${inp('Word / expression',v.term,'vocabulary.'+i+'.term')}${field('Definition',v.definition,'vocabulary.'+i+'.definition')}${field('Example',v.example,'vocabulary.'+i+'.example')}</div>`).join('');
  const pro=d.pronunciation.map((v,i)=>`<div class="pr-editor-item"><div class="pr-item"><strong>Pronunciation ${i+1}</strong>${button('Remover','remove-pronunciation',i)}</div>${inp('Word',v.word,'pronunciation.'+i+'.word')}${inp('Tip',v.hint,'pronunciation.'+i+'.hint')}${inp('IPA (optional)',v.ipa,'pronunciation.'+i+'.ipa')}</div>`).join('');
  const assessment=P.criteria.map(k=>`<label>${k}<select data-pr-field="assessment.${k}"><option value="">Not assessed</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${d.assessment[k]===n?'selected':''}>${n} — ${P.ranks[n]}</option>`).join('')}</select></label>`).join('');
  const guides=d.homework.map((u,i)=>`<div class="pr-item"><span>${E(u.title||'Unit '+u.unit)}</span>${button('Remover','remove-homework',i)}</div>`).join('');
  const writing=d.writing?field('Writing prompt',d.writing.prompt,'writing.prompt')+field('Additional instruction',d.writing.instruction,'writing.instruction')+inp('Word of the Day (lesson date)',d.writing.word_of_day,'writing.word_of_day')+button('Remover tarefa','remove-writing'):button('+ Adicionar Writing Practice','add-writing');
  dialog.innerHTML=heading+`<div class="pr-editor-tools">${button('Criar relatório manualmente','manual')}<label class="btn-ghost pr-import-label">Importar JSON<input type="file" data-pr-import accept=".json,application/json"></label><span class="small-note">${d._meta?.awaiting_validation?'<span style="display:inline-block;background:#1E3D2F;color:#F3EFE6;border:1px solid #B69A69;border-radius:999px;padding:2px 10px;font-weight:700">Aguardando validação</span> Rascunho gerado automaticamente · revise e publique':current.published?'Publicado · edite o rascunho sem alterar o aluno':'Ainda não publicado'}</span></div><div class="pr-editor-item"><h3>Highlight</h3>${field('Feedback (se vazio, incentivo automático)',d.highlight,'highlight')}</div><div class="pr-editor-item"><h3>Review</h3>${review||'<p>Nada específico a revisar.</p>'}${button('+ Adicionar revisão','add-review')}</div><div class="pr-editor-item"><h3>Vocabulary</h3>${vocab}${button('+ Adicionar vocabulário','add-vocabulary')}</div><div class="pr-editor-item"><h3>Pronunciation</h3>${pro}${button('+ Adicionar pronúncia','add-pronunciation')}</div><div class="pr-editor-item"><h3>Performance Overview</h3><div class="pr-editor-grid">${assessment}</div></div><div class="pr-editor-item"><h3>Your Next Step</h3>${field('Learning objective',d.next_step,'next_step')}</div><div class="pr-editor-item"><h3>Homework</h3><p>Até duas unidades. Se não houver correspondência, deixe vazio ou escreva uma tarefa.</p>${guides}<label>Selecionar material do catálogo<select data-pr-guide><option value="">Selecione…</option>${current.materials.map((m,i)=>`<option value="${i}">${E((m.sublevel==='C1'?'C1+':m.sublevel||'')+' · '+m.title)}</option>`).join('')}</select></label>${button('+ Vincular unidade','add-homework')}${field('Custom homework',d.manual_homework,'manual_homework')}</div><div class="pr-editor-item"><h3>Writing Practice</h3>${writing}</div><footer class="pr-editor-tools">${button('Salvar rascunho','save')}${button('Prévia do aluno','preview')}<button type="button" class="btn-dark-sm" data-pr-admin="publish">Publicar relatório</button></footer>`;
 }
 async function wordOfDay(){const date=current.lesson.lesson_date;if(!date)return '';const days=Math.floor((Date.parse(date+'T00:00:00Z')-Date.UTC(2026,8,25))/86400000);if(!Number.isFinite(days))return '';const {data}=await sb.from('word_of_day').select('term').eq('day_index',((days%365)+365)%365+1).maybeSingle();return data?.term||''}
 async function importFile(file){if(!file||!current)return;try{if(file.size>65536)throw Error('Arquivo JSON muito grande.');const raw=JSON.parse(await file.text());if(!(raw.student_id||raw.student)||!(raw.date||raw.lesson_id))throw Error('Informe o aluno e a data da aula no JSON.');if(raw.student_id&&raw.student_id!==current.lesson.student_id)throw Error('Aluno não corresponde à aula.');if(raw.lesson_id&&raw.lesson_id!==current.lesson.id)throw Error('Aula não corresponde ao arquivo.');if(raw.date&&raw.date!==current.lesson.lesson_date&&raw.date!==current.lesson.lesson_date?.split('-').reverse().join('/'))throw Error('Data não corresponde à aula.');if(raw.student){const name=current.profile.toLocaleLowerCase();const given=String(raw.student).trim().toLocaleLowerCase();if(given!==name&&given!==name.split(' ')[0])throw Error('Nome do aluno não corresponde à aula.');}if(!await portalConfirm('Importar para '+current.profile+' · '+current.lesson.title+' · '+current.lesson.lesson_date+'?'))return;const r=P.normalize(raw,current.materials);if(r.writing&&!r.writing.word_of_day)r.writing.word_of_day=await wordOfDay();current.draft=r;current.dirty=true;draw()}catch(e){err(e)}}
 async function act(action,index){if(action==='close')return close();if(!current||busy)return;const d=current.draft;
  try{
   if(action==='print'){P.printReport(dialog);return}
   if(action==='edit'){current.preview=false;draw();return}
   if(action==='preview'){current.preview=true;draw();return}
   if(action==='manual'){if(!await portalConfirm('Iniciar um relatório em branco? O rascunho salvo não será alterado até salvar.'))return;current.draft=P.blank()}
   else if(action==='add-review'){if(d.review.length>=2)throw Error('Máximo de duas revisões.');d.review.push({mode:'topic',topic:'',explanation:'',original:'',correction:'',examples:[],units:[]})}
   else if(action==='add-vocabulary'){if(d.vocabulary.length>=3)throw Error('Máximo de três itens.');d.vocabulary.push({term:'',definition:'',example:''})}
   else if(action==='add-pronunciation'){if(d.pronunciation.length>=2)throw Error('Máximo de dois itens.');d.pronunciation.push({word:'',hint:'',ipa:''})}
   else if(action==='add-homework'){const el=dialog.querySelector('[data-pr-guide]');if(el.value==='')return;const m=current.materials[Number(el.value)],unit=P.unitCode(m.title);if(d.homework.some(x=>x.unit===unit))return;if(d.homework.length>=2)throw Error('Máximo de duas unidades.');d.homework.push({unit,title:m.title,material_id:m.id})}
   else if(action==='add-writing'){d.writing={prompt:'',instruction:'',word_of_day:await wordOfDay()}}
   else if(action==='remove-writing'){d.writing=null}
   else if(action.startsWith('remove-')){d[action.slice(7)].splice(index,1)}
   else if(action==='save'||action==='publish'){
    if(!P.enabled())throw Error('Ative a identidade 2027.');
    const r=P.normalize(d,current.materials,{manual:true});const l=current.lesson;
    if(action==='publish'&&!await portalConfirm('Publicar relatório individual para '+current.profile+'?'))return;
    busy=true;try{if(action==='publish'){const state=window.PortalBrand?.state();const {data:{user}}=await sb.auth.getUser();if(state?.active!=='2027'&&l.student_id!==user?.id)throw Error('Durante a prévia, publique apenas no Perfil de Teste.');}
    // Publicar antes de salvar o rascunho normalizado: a política do banco libera
    // aula arquivada enquanto o rascunho ainda tem _meta.awaiting_validation.
    if(action==='publish'){fail(await sb.from('performance_reports').upsert({lesson_id:l.id,content:r,published_at:new Date().toISOString()},{onConflict:'lesson_id'}));current.published=true;current.awaitingValidation=false}
    fail(await sb.from('performance_report_drafts').upsert({lesson_id:l.id,content:r,updated_at:new Date().toISOString()},{onConflict:'lesson_id'}));current.draft=r;current.dirty=false;portalAlert(action==='publish'?'Relatório publicado com sucesso.':'Rascunho salvo com sucesso.');draw();return}finally{busy=false}
   }
   current.dirty=true;draw();
  }catch(e){err(e)}
 }
 function mount(){document.querySelectorAll('[data-pr-lesson]').forEach(e=>{e.hidden=!P.enabled()})}
 document.addEventListener('portal-brand-updated',()=>{mount();if(!P.enabled()&&dialog?.open){dialog.close();current=null;request++}});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-pr-lesson]');if(b)open(b.dataset.prLesson)});
 window.PortalReportAdmin={open,mount,buttons(rows,ctx){return '<div class="pr-calendar-actions">'+rows.filter(l=>l.id&&l.archived_year==null&&(!l.calendar_status||l.calendar_status==='done')).map(l=>`<button type="button" class="btn-dark-sm" data-pr-lesson="${E(l.id)}" ${P.enabled()?'':'hidden'}>Performance Report${ctx.group?' · '+E(ctx.members.find(s=>s.id===l.student_id)?.full_name||'Aluno'):''}</button>`).join('')+'</div>'}};
})();

