(function(){
 'use strict';
 const P=window.PortalPerformance,E=P.esc;let reports=new Map(),progress=new Map(),dialog=null,ctx=null,busy=false,request=0;
 const fail=r=>{if(r.error)throw r.error;return r.data};
 async function load(lessons,profile){reports=new Map();progress=new Map();if(!P.enabled())return;try{const ids=lessons.map(l=>l.id);for(let i=0;i<ids.length;i+=100){const batch=ids.slice(i,i+100);const rows=fail(await sb.from('performance_reports').select('lesson_id,content,published_at').in('lesson_id',batch));for(const r of rows||[])reports.set(r.lesson_id,r)}}catch(e){console.warn('Native reports unavailable',e)}}
 function tile(lesson){if(!P.enabled()||!reports.has(lesson.id))return '';return `<button type="button" class="student-material-tile pr-tile" data-pr-open="${E(lesson.id)}"><span class="student-material-icon type-rep">R</span><span class="student-material-text"><strong>Performance Report</strong><small>Personalized feedback · 3 min</small></span><span class="student-material-caret">›</span></button>`}
 function ensure(){if(dialog)return;dialog=document.createElement('dialog');dialog.className='pr-editor-dialog pr-student-dialog';P.bindBackdrop(dialog,()=>{if(!busy)dialog.close()});dialog.addEventListener('click',e=>{const b=e.target.closest('[data-pr-action]');if(b)act(b.dataset.prAction,Number(b.dataset.index));if(e.target.closest('[data-pr-print]')&&!busy)P.printReport(dialog);if(e.target.closest('[data-pr-close]')&&!busy)dialog.close()});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>{if(!dialog.open){ctx=null;request++}});document.body.append(dialog)}
 async function open(id){if(!P.enabled()||!reports.has(id))return;ensure();if(dialog.open)return;const seq=++request,row=reports.get(id);ctx=null;dialog.innerHTML='<p>Loading report…</p>';dialog.showModal();try{const [p,w,v]=await Promise.all([sb.from('performance_report_progress').select('*').eq('lesson_id',id).maybeSingle(),sb.from('text_submissions').select('id,status').eq('report_lesson_id',id).maybeSingle(),sb.from('report_saved_vocabulary').select('term').eq('student_id',myProfile.id)]).then(x=>x.map(fail));if(!dialog.open||seq!==request)return;ctx={id,r:row.content,progress:p||{},submission:w,saved:new Set((v||[]).map(x=>x.term))};draw()}catch(e){if(!dialog.open||seq!==request)return;dialog.innerHTML='<p>Unable to load report. '+E(e.message)+'</p><button class="btn-ghost" data-pr-close>Close</button>'}}
 function draw(){if(!ctx)return;const l=myLessons.find(x=>x.id===ctx.id);dialog.innerHTML=`<header class="pr-editor-head"><div><h1>Performance Report</h1><p>${E(l?.title)} · ${E(l?.topic)} · ${E(l?.lesson_date)}</p></div><div class="pr-header-actions"><button type="button" class="btn-ghost" data-pr-print>Print / Save PDF</button><button type="button" class="btn-ghost" data-pr-close>Close</button></div></header>`+P.render(ctx.r,ctx)}
 async function act(action,i){if(!ctx||busy||!P.enabled())return;busy=true;try{
  if(action==='reviewed'||action==='homework'){const key=action==='reviewed'?'reviewed':'homework_done',patch={[key]:!ctx.progress[key]};fail(await sb.from('performance_report_progress').upsert({lesson_id:ctx.id,reviewed:!!ctx.progress.reviewed,homework_done:!!ctx.progress.homework_done,...patch,updated_at:new Date().toISOString()},{onConflict:'lesson_id'}));Object.assign(ctx.progress,patch)}
  else if(action==='save-word'){const word=ctx.r.vocabulary[i];if(!word)return;if(ctx.saved.has(word.term)){fail(await sb.from('report_saved_vocabulary').delete().eq('student_id',myProfile.id).eq('term',word.term));ctx.saved.delete(word.term)}else{fail(await sb.from('report_saved_vocabulary').upsert({student_id:myProfile.id,...word},{onConflict:'student_id,term'}));ctx.saved.add(word.term)}}
  else if(action==='guide'){const u=ctx.r.homework[i];if(!u)return;const m=fail(await sb.from('grammar_materials').select('id,title,file_path,file_path_en').eq('id',u.material_id).maybeSingle());if(!m)throw Error('Grammar Guide currently unavailable.');if(!grammarUnlocked)throw Error('Grammar Guides are currently locked.');window.location.href='guias-gramatica.html?unit='+encodeURIComponent(m.id);return}
  else if(action==='submit-writing'){
   if(ctx.submission)return;const content=dialog.querySelector('[data-pr-writing]')?.value.trim()||'';if(content.length<30||content.length>2000)throw Error('Write between 30 and 2,000 characters.');
   const word_count=content.split(/\s+/).length,l=myLessons.find(l=>l.id===ctx.id);
   const row=fail(await sb.from('text_submissions').insert({student_id:myProfile.id,content,word_count,report_lesson_id:ctx.id}).select('id,status,report_lesson_context,report_writing_prompt').single());
   ctx.submission=row;draw();if(typeof logActivity==='function')logActivity(myProfile.id,'text_submission',word_count+' words');
   if(!isTestStudentProfile(myProfile)){try{const admin=fail(await sb.from('profiles').select('email,full_name').eq('role','admin').limit(1).single());
    const message=myProfile.full_name+' enviou uma Writing Practice ('+word_count+' palavras). '+row.report_lesson_context;
    const html='<p><strong>Pergunta original:</strong> '+E(row.report_writing_prompt)+'</p><p><strong>Texto do aluno:</strong></p><p>'+E(content).replace(/\n/g,'<br>')+'</p>';
    const sent=await sendLessonNotification(admin.email,admin.full_name,message,'Novo texto para correção de '+myProfile.full_name,html);
    if(!sent.ok)throw Error(sent.err||'Email failed');}catch(error){console.warn('Report writing email failed',error);portalAlert('Texto salvo para correção. O aviso por e-mail não foi enviado; o professor pode acessar o texto no portal.');}
   }
   return
  }
  draw();
 }catch(e){portalAlert(e.message||'Unable to complete this action.')}finally{busy=false}}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-pr-open]');if(b)open(b.dataset.prOpen)});
 document.addEventListener('portal-brand-updated',async()=>{if(!P.enabled()){reports.clear();dialog?.close();if(typeof renderLessonsList==='function')renderLessonsList();return}if(typeof myLessons!=='undefined'&&myProfile){await load(myLessons,myProfile);renderLessonsList()}});
 window.PortalReportStudent={load,tile,count:()=>reports.size};
})();

