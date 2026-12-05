/* Student lesson-topic suggestions. Only the teacher can change status (RLS). */
(function(g){
 'use strict';
 const copy={
  pt:{title:'Escolha o assunto da sua aula',intro:'O que você gostaria de conversar na próxima aula? Envie suas sugestões e acompanhe os temas já trabalhados.',label:'Sugestão de assunto',placeholder:'Ex.: viagens, entrevistas de emprego, inteligência artificial…',send:'Enviar sugestão',history:'Minhas sugestões',pending:'Pendente',covered:'Trabalhado em aula',empty:'Você ainda não enviou sugestões.',loading:'Carregando…',error:'Não foi possível carregar as sugestões. Tente novamente.',saveError:'Não foi possível salvar. Tente novamente.',saved:'Sugestão enviada!',invalid:'Digite um assunto de até 500 caracteres.'},
  en:{title:'Choose your lesson topic',intro:'What would you like to talk about in class? Send your suggestions and keep track of the topics you have covered.',label:'Topic suggestion',placeholder:'E.g. travel, job interviews, artificial intelligence…',send:'Submit suggestion',history:'My suggestions',pending:'Pending',covered:'Covered',empty:'You have not submitted any suggestions yet.',loading:'Loading…',error:'Could not load suggestions. Try again.',saveError:'Could not save. Try again.',saved:'Suggestion sent!',invalid:'Enter a topic of up to 500 characters.'}
 };
 const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const normalize=value=>String(value??'').trim();
 const valid=value=>{const s=normalize(value);return s.length>0&&s.length<=500;};
 function statusText(status,lang='pt'){return status==='covered'?copy[lang].covered:copy[lang].pending;}
 function badge(status,lang){const covered=status==='covered';return '<span style="display:inline-flex;align-items:center;gap:6px;color:'+(covered?'var(--sage)':'var(--text-soft)')+'"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/>'+(covered?'<path d="m8 12 3 3 5-6"/>':'<path d="M12 7v5l3 2"/>')+'</svg>'+esc(statusText(status,lang))+'</span>';}
 async function list(db,id){const {data,error}=await db.from('lesson_topic_suggestions').select('id,topic,status,created_at').eq('student_id',id).order('created_at',{ascending:false});if(error)throw error;return data||[];}
 async function submit(db,id,topic){if(!valid(topic))throw Error('invalid topic');const {error}=await db.from('lesson_topic_suggestions').insert({student_id:id,topic:normalize(topic)});if(error)throw error;}
 async function markSeen(db,profile){
  if(profile.lesson_topics_seen_at)return;
  const {error}=await db.from('profiles').update({lesson_topics_seen_at:new Date().toISOString()}).eq('id',profile.id).is('lesson_topics_seen_at',null);
  if(error)throw error;
 }
 async function classify(db,studentId,id,status){if(!['pending','covered'].includes(status))throw Error('invalid status');const {data,error}=await db.from('lesson_topic_suggestions').update({status}).eq('id',id).eq('student_id',studentId).select('id,status').single();if(error||!data||data.status!==status)throw error||Error('status not saved');}
 function date(value,lang){const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleDateString(lang==='en'?'en-US':'pt-BR');}
 function rowsMarkup(rows,lang,teacher=false){const t=copy[lang];return rows.length?rows.map((row,i)=>'<article style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;border-top:1px solid var(--line);padding:15px 0"><div style="flex:1;min-width:160px"><strong style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(row.topic)+'</strong><div class="small-note">'+esc(date(row.created_at,lang))+'</div></div><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">'+badge(row.status,lang)+(teacher?'<select aria-label="Status da sugestão" data-topic-index="'+i+'" style="width:auto;margin:0"><option value="pending" '+(row.status==='pending'?'selected':'')+'>Pendente</option><option value="covered" '+(row.status==='covered'?'selected':'')+'>Trabalhado em aula</option></select>':'')+'</div></article>').join(''):'<p class="small-note">'+esc(teacher?'Este aluno ainda não enviou sugestões.':t.empty)+'</p>';}
 async function mountStudent(root,id,lang){
  const t=copy[lang];root.innerHTML='<div class="topline"><h1>'+esc(t.title)+'</h1></div><section class="box"><p>'+esc(t.intro)+'</p><form id="lesson-topic-form"><label>'+esc(t.label)+'<textarea id="lesson-topic-input" rows="3" required maxlength="500" placeholder="'+esc(t.placeholder)+'"></textarea></label><button type="submit" class="btn-primary">'+esc(t.send)+'</button><p id="lesson-topic-feedback" class="small-note" role="status"></p></form></section><section class="box"><h3>'+esc(t.history)+'</h3><div id="lesson-topic-list" aria-live="polite">'+esc(t.loading)+'</div></section>';
  const form=root.querySelector('#lesson-topic-form'),input=root.querySelector('#lesson-topic-input'),feedback=root.querySelector('#lesson-topic-feedback'),holder=root.querySelector('#lesson-topic-list'),button=form.querySelector('button');
  const refresh=async()=>{try{const data=await list(sb,id);if(holder.isConnected)holder.innerHTML=rowsMarkup(data,lang);}catch(_){if(holder.isConnected)holder.textContent=t.error;}};
  form.addEventListener('submit',async e=>{e.preventDefault();if(button.disabled)return;if(!valid(input.value)){feedback.textContent=t.invalid;return;}button.disabled=true;feedback.textContent='';try{await submit(sb,id,input.value);input.value='';feedback.textContent=t.saved;await refresh();}catch(_){feedback.textContent=t.saveError;}finally{button.disabled=false;}});
  await refresh();
 }
 async function mountTeacher(root,id){
  if(!root)return;
  root.innerHTML='<section class="box"><h3>Sugestões de assunto</h3><p class="small-note">Classifique o tema como trabalhado em aula quando ele for abordado. O aluno acompanhará o status no portal.</p><p data-topic-feedback role="status" class="small-note"></p><div data-topic-list aria-live="polite">Carregando…</div></section>';
  const holder=root.querySelector('[data-topic-list]'),feedback=root.querySelector('[data-topic-feedback]');
  try{const rows=await list(sb,id);if(!holder.isConnected)return;holder.innerHTML=rowsMarkup(rows,'pt',true);
   holder.querySelectorAll('[data-topic-index]').forEach(select=>select.addEventListener('change',async()=>{const row=rows[Number(select.dataset.topicIndex)],prior=row.status,next=select.value;select.disabled=true;feedback.textContent='';try{await classify(sb,id,row.id,next);if(holder.isConnected)await mountTeacher(root,id);}catch(_){select.value=prior;feedback.textContent=copy.pt.saveError;}finally{select.disabled=false;}}));
  }catch(_){if(holder.isConnected)holder.textContent=copy.pt.error;}
 }
 async function initStudent(){
  try{const session=await requireSession();if(!session)return;const authProfile=await getMyProfile(session.user.id);
   if(!authProfile){await signOutAndRedirect();return;}if(!canAccessStudentPortal(authProfile)){location.href='admin.html';return;}
   const profile=studentPortalProfile(authProfile);
   // Mark only the authenticated user's first visit; the badge is already absent on this page.
   try{await markSeen(sb,profile);g.__dcLessonTopicsSeen=true;}catch(error){console.warn('Could not record first lesson-topic visit',error);}
   await syncLanguageFromProfile(profile);translateStaticChrome();document.getElementById('lang-switcher-container').innerHTML=buildLanguageSwitcher(profile.id);
   await syncThemeFromProfile(profile);document.getElementById('theme-toggle-container').innerHTML=buildThemeToggle(profile.id);
   const [grammar,notifications]=await Promise.all([isGrammarUnlocked(),getNotificationCounts(profile.id)]);
   document.getElementById('nav-container').innerHTML=buildStudentTopNav('assuntos',grammar,notifications);
   await mountStudent(document.getElementById('main-content'),profile.id,getLang()==='en'?'en':'pt');
  }catch(error){console.error('Lesson topic suggestions unavailable',error);const root=document.getElementById('main-content');if(root)root.textContent=copy.pt.error;}
 }
 const api={initStudent,mountStudent,mountTeacher,valid,normalize,statusText,rowsMarkup,list,submit,classify,markSeen};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.PortalLessonTopics=api;
})(typeof window!=='undefined'?window:globalThis);
