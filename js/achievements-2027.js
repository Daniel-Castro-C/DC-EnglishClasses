/* Official Signature 2027 catalogue. Server controls real awards. */
(function(root){
'use strict';
const catalog=[
  {
    "id": "learning-journey-001",
    "name": "First Step",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 1,
    "metric": "completed_classes",
    "threshold": 1,
    "pt": "Concluir 1 aula.",
    "en": "Complete 1 class.",
    "file": "badges/signature-2027/learning-journey-001.png"
  },
  {
    "id": "learning-journey-010",
    "name": "Getting Started",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 2,
    "metric": "completed_classes",
    "threshold": 10,
    "pt": "Concluir 10 aulas.",
    "en": "Complete 10 classes.",
    "file": "badges/signature-2027/learning-journey-010.png"
  },
  {
    "id": "learning-journey-030",
    "name": "Building Momentum",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 3,
    "metric": "completed_classes",
    "threshold": 30,
    "pt": "Concluir 30 aulas.",
    "en": "Complete 30 classes.",
    "file": "badges/signature-2027/learning-journey-030.png"
  },
  {
    "id": "learning-journey-050",
    "name": "Committed Learner",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 4,
    "metric": "completed_classes",
    "threshold": 50,
    "pt": "Concluir 50 aulas.",
    "en": "Complete 50 classes.",
    "file": "badges/signature-2027/learning-journey-050.png"
  },
  {
    "id": "learning-journey-075",
    "name": "Going Further",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 5,
    "metric": "completed_classes",
    "threshold": 75,
    "pt": "Concluir 75 aulas.",
    "en": "Complete 75 classes.",
    "file": "badges/signature-2027/learning-journey-075.png"
  },
  {
    "id": "learning-journey-100",
    "name": "Milestone Achiever",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 6,
    "metric": "completed_classes",
    "threshold": 100,
    "pt": "Concluir 100 aulas.",
    "en": "Complete 100 classes.",
    "file": "badges/signature-2027/learning-journey-100.png"
  },
  {
    "id": "learning-journey-150",
    "name": "Dedicated Learner",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 7,
    "metric": "completed_classes",
    "threshold": 150,
    "pt": "Concluir 150 aulas.",
    "en": "Complete 150 classes.",
    "file": "badges/signature-2027/learning-journey-150.png"
  },
  {
    "id": "learning-journey-200",
    "name": "Excellence in Progress",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 8,
    "metric": "completed_classes",
    "threshold": 200,
    "pt": "Concluir 200 aulas.",
    "en": "Complete 200 classes.",
    "file": "badges/signature-2027/learning-journey-200.png"
  },
  {
    "id": "learning-journey-300",
    "name": "Lifelong Learner",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 9,
    "metric": "completed_classes",
    "threshold": 300,
    "pt": "Concluir 300 aulas.",
    "en": "Complete 300 classes.",
    "file": "badges/signature-2027/learning-journey-300.png"
  },
  {
    "id": "learning-journey-500",
    "name": "Legacy",
    "category": "Learning Journey",
    "categoryPt": "Jornada de aprendizagem",
    "order": 10,
    "metric": "completed_classes",
    "threshold": 500,
    "pt": "Concluir 500 aulas.",
    "en": "Complete 500 classes.",
    "file": "badges/signature-2027/learning-journey-500.png"
  },
  {
    "id": "independent-learning-curious-mind",
    "name": "Curious Mind",
    "category": "Independent Learning",
    "categoryPt": "Aprendizagem independente",
    "order": 1,
    "metric": "completed_grammar_guides",
    "threshold": 1,
    "pt": "Concluir o primeiro Grammar Guide.",
    "en": "Complete your first Grammar Guide.",
    "file": "badges/signature-2027/independent-learning-curious-mind.png"
  },
  {
    "id": "independent-learning-grammar-explorer",
    "name": "Grammar Explorer",
    "category": "Independent Learning",
    "categoryPt": "Aprendizagem independente",
    "order": 2,
    "metric": "completed_grammar_guides",
    "threshold": 10,
    "pt": "Concluir 10 Guias de Gramática.",
    "en": "Complete 10 Grammar Guides.",
    "file": "badges/signature-2027/independent-learning-grammar-explorer.png"
  },
  {
    "id": "independent-learning-practice-makes-progress",
    "name": "Practice Makes Progress",
    "category": "Independent Learning",
    "categoryPt": "Aprendizagem independente",
    "order": 3,
    "metric": "completed_interactive_exercises",
    "threshold": 10,
    "pt": "Concluir 10 exercícios interativos.",
    "en": "Complete 10 interactive exercises.",
    "file": "badges/signature-2027/independent-learning-practice-makes-progress.png"
  },
  {
    "id": "independent-learning-beyond-the-classroom",
    "name": "Beyond the Classroom",
    "category": "Independent Learning",
    "categoryPt": "Aprendizagem independente",
    "order": 4,
    "metric": "completed_interactive_exercises",
    "threshold": 50,
    "pt": "Concluir 50 exercícios interativos.",
    "en": "Complete 50 interactive exercises.",
    "file": "badges/signature-2027/independent-learning-beyond-the-classroom.png"
  },
  {
    "id": "independent-learning-grammar-master",
    "name": "Grammar Master",
    "category": "Independent Learning",
    "categoryPt": "Aprendizagem independente",
    "order": 5,
    "metric": "completed_grammar_guides",
    "threshold": 50,
    "pt": "Concluir 50 Guias de Gramática.",
    "en": "Complete 50 Grammar Guides.",
    "file": "badges/signature-2027/independent-learning-grammar-master.png"
  },
  {
    "id": "writing-journey-first-draft",
    "name": "First Draft",
    "category": "Writing Journey",
    "categoryPt": "Jornada de escrita",
    "order": 1,
    "metric": "submitted_texts",
    "threshold": 1,
    "pt": "Enviar o primeiro texto para correção.",
    "en": "Submit your first text for correction.",
    "file": "badges/signature-2027/writing-journey-first-draft.png"
  },
  {
    "id": "writing-journey-developing-a-voice",
    "name": "Developing a Voice",
    "category": "Writing Journey",
    "categoryPt": "Jornada de escrita",
    "order": 2,
    "metric": "submitted_texts",
    "threshold": 5,
    "pt": "Enviar 5 textos para correção.",
    "en": "Submit 5 texts for correction.",
    "file": "badges/signature-2027/writing-journey-developing-a-voice.png"
  },
  {
    "id": "writing-journey-confident-writer",
    "name": "Confident Writer",
    "category": "Writing Journey",
    "categoryPt": "Jornada de escrita",
    "order": 3,
    "metric": "submitted_texts",
    "threshold": 15,
    "pt": "Enviar 15 textos para correção.",
    "en": "Submit 15 texts for correction.",
    "file": "badges/signature-2027/writing-journey-confident-writer.png"
  },
  {
    "id": "writing-journey-the-art-of-revision",
    "name": "The Art of Revision",
    "category": "Writing Journey",
    "categoryPt": "Jornada de escrita",
    "order": 4,
    "metric": "revised_texts_after_feedback",
    "threshold": 1,
    "pt": "Reescrever um texto após receber feedback.",
    "en": "Rewrite a text after receiving feedback.",
    "file": "badges/signature-2027/writing-journey-the-art-of-revision.png"
  },
  {
    "id": "commitment-consistency-01",
    "name": "Consistency Matters",
    "category": "Commitment & Consistency",
    "categoryPt": "Comprometimento e consistência",
    "order": 1,
    "metric": "consecutive_attended_classes",
    "threshold": 10,
    "pt": "Comparecer a 10 aulas consecutivas.",
    "en": "Attend 10 consecutive classes.",
    "file": "badges/signature-2027/commitment-consistency-01.png"
  },
  {
    "id": "commitment-consistency-02",
    "name": "Unstoppable",
    "category": "Commitment & Consistency",
    "categoryPt": "Comprometimento e consistência",
    "order": 2,
    "metric": "consecutive_attended_classes",
    "threshold": 25,
    "pt": "Comparecer a 25 aulas consecutivas.",
    "en": "Attend 25 consecutive classes.",
    "file": "badges/signature-2027/commitment-consistency-02.png"
  },
  {
    "id": "commitment-consistency-03",
    "name": "One Year Stronger",
    "category": "Commitment & Consistency",
    "categoryPt": "Comprometimento e consistência",
    "order": 3,
    "metric": "completed_membership_years",
    "threshold": 1,
    "pt": "Completar um ano como aluno.",
    "en": "Complete one year as a student.",
    "file": "badges/signature-2027/commitment-consistency-03.png"
  },
  {
    "id": "commitment-consistency-04",
    "name": "Two Years of Growth",
    "category": "Commitment & Consistency",
    "categoryPt": "Comprometimento e consistência",
    "order": 4,
    "metric": "completed_membership_years",
    "threshold": 2,
    "pt": "Completar dois anos como aluno.",
    "en": "Complete two years as a student.",
    "file": "badges/signature-2027/commitment-consistency-04.png"
  },
  {
    "id": "special-achievements-finding-your-voice",
    "name": "Finding Your Voice",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 1,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Demonstrar evolução significativa na conversação.",
    "en": "Demonstrate significant improvement in speaking.",
    "file": "badges/signature-2027/special-achievements-finding-your-voice.png"
  },
  {
    "id": "special-achievements-breaking-barriers",
    "name": "Breaking Barriers",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 2,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Superar uma dificuldade importante no aprendizado.",
    "en": "Overcome a major learning difficulty.",
    "file": "badges/signature-2027/special-achievements-breaking-barriers.png"
  },
  {
    "id": "special-achievements-remarkable-progress",
    "name": "Remarkable Progress",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 3,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Apresentar uma evolução acadêmica excepcional.",
    "en": "Demonstrate exceptional academic progress.",
    "file": "badges/signature-2027/special-achievements-remarkable-progress.png"
  },
  {
    "id": "special-achievements-english-in-action",
    "name": "English in Action",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 4,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Utilizar o inglês em uma situação profissional relevante.",
    "en": "Use English in a meaningful professional situation.",
    "file": "badges/signature-2027/special-achievements-english-in-action.png"
  },
  {
    "id": "special-achievements-beyond-borders",
    "name": "Beyond Borders",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 5,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Utilizar o inglês em uma experiência internacional.",
    "en": "Use English in an international experience.",
    "file": "badges/signature-2027/special-achievements-beyond-borders.png"
  },
  {
    "id": "special-achievements-outstanding-achievement",
    "name": "Outstanding Achievement",
    "category": "Special Achievements",
    "categoryPt": "Conquistas especiais",
    "order": 6,
    "metric": "teacher_award",
    "threshold": null,
    "pt": "Receber um reconhecimento especial do professor.",
    "en": "Receive special recognition from the teacher.",
    "file": "badges/signature-2027/special-achievements-outstanding-achievement.png"
  }
];
const byId=new Map(catalog.map(b=>[b.id,b]));
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function simulation(classes=0,extra={}){
 const metrics={completed_classes:classes,...extra};
 return {metrics,awards:catalog.filter(b=>b.threshold!==null&&metrics[b.metric]!=null&&Number(metrics[b.metric])>=b.threshold).map(b=>({badge_id:b.id,awarded_at:'2026-01-01T00:00:00Z',source:'automatic'})),simulated:true};
}
async function load(db,studentId,{test=false,visitor=false,classes=0}={}){
 if(visitor)return simulation(classes);
 if(test){
  const saved=testState(studentId);
  const data=simulation(classes,{completed_grammar_guides:3,completed_interactive_exercises:Object.keys(saved.exercises).length,submitted_texts:1,revised_texts_after_feedback:0,consecutive_attended_classes:0,completed_membership_years:1});
  data.awards.push(...saved.specials.filter(id=>byId.get(id)?.metric==='teacher_award').map(id=>({badge_id:id,awarded_at:'2026-01-02T00:00:00Z',source:'teacher'})));
  return data;
 }
 try{
  const {data,error}=await db.rpc('portal_sync_achievements',{p_student:studentId});
  if(error||!Array.isArray(data?.awards))throw error||Error('Invalid achievement result');
  return {metrics:data.metrics||{},awards:data.awards.filter(a=>byId.has(a.badge_id))};
 }catch(error){
  console.warn('Achievements synchronization unavailable',error);
  try{
   const {data,error}=await db.from('student_badge_awards').select('badge_id,awarded_at,source').eq('student_id',studentId);
   if(error)throw error;
   return {metrics:{},awards:(data||[]).filter(a=>byId.has(a.badge_id)),unavailable:true};
  }catch(_){return {metrics:{},awards:[],unavailable:true};}
 }
}
function testState(id){
 try{const x=JSON.parse(sessionStorage.getItem('dc_signature_badges_test_v1_'+id)||'{}');return {specials:Array.isArray(x.specials)?x.specials:[],exercises:x.exercises&&typeof x.exercises==='object'?x.exercises:{}};}catch(_){return {specials:[],exercises:{}};}
}
function saveTestState(id,state){sessionStorage.setItem('dc_signature_badges_test_v1_'+id,JSON.stringify(state));}
function modern(){return typeof document==='undefined'||document.body?.dataset?.portalIdentity!=='2026';}
function render(data,lang='pt',{title=true}={}){
 const en=lang==='en',awards=new Set((data?.awards||[]).map(x=>x.badge_id));
 const groups=[...new Set(catalog.map(b=>b.category))];
 const img=b=>'<div class="signature-badge-image"><img class="signature-badge-art" loading="lazy" width="144" height="144" src="'+esc(b.file)+'" alt="'+esc(b.name)+'" onerror="this.hidden=true;this.parentElement.classList.add(\'signature-badge-missing\')"><span class="signature-badge-fallback" aria-hidden="true">'+(b.threshold??'✦')+'</span></div>';
 const group=category=>{
  const items=catalog.filter(b=>b.category===category),n=items.filter(b=>awards.has(b.id)).length;
  const ordered=[...items.filter(b=>awards.has(b.id)).reverse(),...items.filter(b=>!awards.has(b.id))];
  const types=[...new Set(items.map(b=>b.metric==='teacher_award'?b.id:b.metric))];
  const typeOf=b=>b.metric==='teacher_award'?b.id:b.metric;
  const preview=types.length>1?types.slice(0,2).map(type=>ordered.find(b=>typeOf(b)===type)):ordered.slice(0,2);
  const remaining=ordered.filter(b=>!preview.includes(b));
  const label=esc(en?category:items[0].categoryPt);
  const badge=b=>{
   const earned=awards.has(b.id),value=data?.metrics?.[b.metric],progress=!earned&&b.threshold&&value!=null?Math.min(100,Math.max(0,Math.floor(Number(value)*100/b.threshold))):null;
   const desc=en?b.en:b.pt;
   return '<div class="signature-badge '+(earned?'is-earned':'is-locked')+'" data-badge-id="'+esc(b.id)+'">'+img(b)+'<strong>'+esc(b.name)+'</strong><small>'+esc(desc)+'</small><span class="signature-badge-state">'+(earned?(en?'Earned':'Conquistada'):b.threshold===null?(en?'Teacher recognition':'Reconhecimento do professor'):(en?'Locked':'Bloqueada'))+'</span>'+(progress===null?'':'<progress max="100" value="'+progress+'" aria-label="'+esc(desc)+'"></progress><small>'+Math.min(Number(value),b.threshold)+' / '+b.threshold+'</small>')+'</div>';
  };
  return '<div class="signature-badge-column"><h3>'+label+'</h3><small class="signature-category-count">'+n+' / '+items.length+'</small><div class="signature-badge-grid signature-badge-preview">'+preview.map(badge).join('')+'</div><details class="signature-badge-category"><summary aria-label="'+esc((en?'Expand or collapse ':'Expandir ou recolher ')+(en?category:items[0].categoryPt))+'"><span aria-hidden="true"></span></summary><div class="signature-badge-grid">'+remaining.map(badge).join('')+'</div></details></div>';
 };
 return '<section class="achievements-wall signature-achievements">'+(title?'<div class="achievements-wall-title">'+(en?'Achievements':'Mural de conquistas')+'</div>':'')+(title?'<button type="button" class="signature-mobile-toggle" aria-expanded="false" onclick="PortalAchievements.mobileToggle(this)">'+(en?'Achievements':'Mural de conquistas')+'<span aria-hidden="true">+</span></button>':'')+'<div class="signature-mobile-content"><p class="signature-achievement-total">'+awards.size+' / '+catalog.length+' '+(en?'achievements earned':'conquistas obtidas')+'</p>'+(data?.unavailable?'<p role="status">'+(en?'Progress is temporarily unavailable. Previously recorded awards are preserved.':'Progresso temporariamente indisponível. As conquistas registradas são preservadas.')+'</p>':'')+'<div class="signature-badge-columns">'+groups.map(group).join('')+'</div>'+(title?'<div class="signature-mobile-actions"><button type="button" class="btn-ghost signature-mobile-more" onclick="PortalAchievements.mobileAll(this)">'+(en?'Show all':'Ver todas')+'</button><button type="button" class="btn-ghost" onclick="PortalAchievements.mobileCollapse(this)">'+(en?'Collapse':'Recolher')+'</button></div>':'')+'</div></section>';
}
function mobileToggle(button){
 const wall=button.closest('.signature-achievements');if(!wall)return;
 if(wall.dataset.mobileStage==='preview'){mobileAll(button);return;}
 if(wall.dataset.mobileStage==='all'){mobileCollapse(button);return;}
 wall.dataset.mobileStage='preview';button.setAttribute('aria-expanded','true');button.querySelector('span').textContent='−';
 wall.querySelectorAll('.signature-badge-category').forEach(d=>d.open=false);
}
function mobileAll(button){
 const wall=button.closest('.signature-achievements');if(!wall)return;
 wall.dataset.mobileStage='all';wall.querySelectorAll('.signature-badge-category').forEach(d=>d.open=true);
}
function mobileCollapse(button){
 const wall=button.closest('.signature-achievements');if(!wall)return;
 delete wall.dataset.mobileStage;wall.querySelectorAll('.signature-badge-category').forEach(d=>d.open=false);
 const toggle=wall.querySelector('.signature-mobile-toggle');toggle.setAttribute('aria-expanded','false');toggle.querySelector('span').textContent='+';toggle.focus();
}
const key=id=>'dc_signature_badges_seen_v1_'+id;
function seen(studentId){
 try{return new Set(JSON.parse(localStorage.getItem(key(studentId))||'[]').filter(id=>byId.has(id)));}catch(_){return new Set();}
}
function pending(data,studentId){
 if(!studentId||data?.simulated||data?.unavailable)return null;
 const known=seen(studentId);
 let old=0;try{old=Number(localStorage.getItem('dc_badge_celebrated_v1_'+studentId))||0;}catch(_){}
 const oldThresholds=new Set([10,30,50,100,150,200]);
 const candidates=(data?.awards||[]).filter(a=>{
  const b=byId.get(a.badge_id);
  return b&&!known.has(b.id)&&!(b.metric==='completed_classes'&&oldThresholds.has(b.threshold)&&b.threshold<=old);
 }).sort((a,b)=>String(a.awarded_at).localeCompare(String(b.awarded_at))||catalog.indexOf(byId.get(a.badge_id))-catalog.indexOf(byId.get(b.badge_id)));
 const next=candidates.at(-1);return next?{...byId.get(next.badge_id),catalogId:next.badge_id}:null;
}
function acknowledge(data,studentId){
 if(!studentId||data?.simulated||data?.unavailable)return;
 const stored=seen(studentId);for(const a of data?.awards||[])if(byId.has(a.badge_id))stored.add(a.badge_id);
 try{localStorage.setItem(key(studentId),JSON.stringify([...stored]));}catch(_){}
}
async function grant(db,id,badgeId,{test=false}={}){
 if(byId.get(badgeId)?.metric!=='teacher_award')throw Error('Only special badges can be granted');
 if(test){const saved=testState(id);if(!saved.specials.includes(badgeId))saved.specials.push(badgeId);saveTestState(id,saved);return;}
 const {error}=await db.from('student_badge_awards').insert({student_id:id,badge_id:badgeId,source:'teacher'});
 if(error)throw error;
}
async function verifyExercise(db,id,exerciseKey,title,{test=false}={}){
 exerciseKey=String(exerciseKey||'').trim();title=String(title||'').trim();
 if(!exerciseKey||!title||exerciseKey.length>200||title.length>200)throw Error('Invalid exercise reference');
 if(test){const saved=testState(id);if(Object.hasOwn(saved.exercises,exerciseKey))throw Error('Duplicate exercise');saved.exercises={...saved.exercises,[exerciseKey]:title};saveTestState(id,saved);return;}
 const {error}=await db.from('student_exercise_completions').insert({student_id:id,exercise_key:exerciseKey,title});
 if(error)throw error;
}
root.PortalAchievements={mobileToggle,mobileAll,mobileCollapse,catalog,simulation,load,render,modern,pending,acknowledge,grant,verifyExercise,byId:id=>byId.get(id)};
})(typeof window!=='undefined'?window:globalThis);
