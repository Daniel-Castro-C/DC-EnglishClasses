/* Shared metric renderer: current portal tokens, no change of visual identity. */
(function(){
 'use strict';
 const words={pt:{journey:'Minha jornada',classes:'Aulas realizadas',time:'Tempo em aula',saved:'Palavras salvas',guides:'Grammar Guides estudados',badges:'Marcos alcançados',year:'Retrospectiva',yearDesc:'Sua evolução neste ano'},en:{journey:'My journey',classes:'Lessons completed',time:'Learning time',saved:'Saved words',guides:'Grammar Guides studied',badges:'Milestones reached',year:'Year in review',yearDesc:'Your progress this year'}};
 function duration(count){if(count==null)return '—';const mins=Math.max(0,Math.trunc(Number(count)||0))*50;return String(Math.floor(mins/60))+'h'+String(mins%60).padStart(2,'0')+'m';}
 function text(n){return n==null?'—':String(Math.max(0,Math.trunc(Number(n)||0)));}
 function metrics({completed=null,saved=null,guides=null,badges=null,grammarUnlocked=false},lang='pt'){
  const labels=words[lang]||words.pt;
  return [[labels.classes,text(completed)],[labels.time,duration(completed)],[labels.saved,text(saved)],...(grammarUnlocked?[[labels.guides,text(guides)]]:[]),[labels.badges,text(badges)]];
 }
 function render(stats,lang='pt',year=null){
  if(year!=null)return retrospectiveCard(stats,lang,year);
  const l=words[lang]||words.pt;
  return '<section class="student-journey-panel"><h2>'+l.journey+'</h2>'+'<div class="student-journey-grid">'+metrics(stats,lang).map(([label,value])=>'<div class="student-journey-card"><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div></section>';
 }
 // The annual review has a distinct celebratory design, not the ordinary dashboard grid.
 const annualCopy={pt:{title:'Sua jornada de inglês',access:'Acessar sua retrospectiva',quote:'Cada conversa leva você um passo adiante.',close:'Voltar à home',congratulations:'Parabéns pela sua evolução!',signature:'Assinatura de Daniel Castro'},en:{title:'Your English Journey',access:'Open your year in review',quote:'Every conversation takes you one step further.',close:'Back to home',congratulations:'Congratulations on your progress!',signature:'Daniel Castro’s signature'}};
 function annualYear(raw){const year=Number(raw);return Number.isInteger(year)&&year>=2000&&year<=2100?year:null;}
 function retrospectiveCard(stats,lang='pt',rawYear){
  const year=annualYear(rawYear);if(!year||!stats)return '';
  const copy=annualCopy[lang]||annualCopy.pt;
  return '<section class="annual-review-card"><header><p class="annual-review-brand">D.C ENGLISH CLASSES</p><h2>'+copy.title+' '+year+'</h2></header><div class="annual-review-metrics">'+metrics(stats,lang).map(([label,value])=>'<div class="annual-review-metric"><strong>'+value+'</strong><span>'+label+'</span></div>').join('')+'</div><footer><p>'+copy.quote+'</p><p class="annual-review-congratulations">'+copy.congratulations+'</p><div class="annual-review-signature"><img class="annual-review-signature-image" alt="'+copy.signature+'" width="176" height="43" hidden><span class="annual-review-signature-name">Daniel Castro</span></div></footer></section>';
 }
 function mountRetrospective(holder,result,lang='pt',db=null){
  if(!holder)return;
  // Remove an open modal cleanly if the preview was withdrawn.
  const previous=holder.querySelector('dialog[open]');if(previous)previous.close();
  holder.replaceChildren();
  const year=annualYear(result?.year);if(!year||!result?.stats)return;
  const copy=annualCopy[lang]||annualCopy.pt;
  holder.innerHTML='<button type="button" class="annual-review-launch" aria-haspopup="dialog"><span aria-hidden="true" class="annual-review-symbol">✦</span><span>'+copy.access+' '+year+'</span><span class="annual-review-arrow" aria-hidden="true">→</span></button><dialog class="annual-review-dialog" aria-label="'+copy.title+' '+year+'">'+retrospectiveCard(result.stats,lang,year)+'<form method="dialog"><button type="submit" class="annual-review-close">'+copy.close+'</button></form></dialog>';
  const button=holder.querySelector('.annual-review-launch'),dialog=holder.querySelector('dialog');
  button.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();loadRetrospectiveSignature(dialog,db);}});
  dialog.addEventListener('close',()=>{if(button.isConnected)button.focus();});
 }
 // Reuse the private, authenticated signature asset already used by the welcome letter.
 // Never expose the source image in repository files, public demos or persistent browser storage.
 let signatureRequest=null;
 async function loadRetrospectiveSignature(holder,db){
  const img=holder?.querySelector('.annual-review-signature-image');
  if(!img||!db?.storage||img.getAttribute('src'))return;
  try{
   if(!signatureRequest)signatureRequest=Promise.resolve().then(async()=>{
    const {data,error}=await db.storage.from('welcome-assets').download('signature.png');
    if(error||!data)throw error||new Error('Signature unavailable');
    return URL.createObjectURL(data);
   }).catch(error=>{signatureRequest=null;throw error;});
   const url=await signatureRequest;
   if(!img.isConnected)return;
   img.onload=()=>{if(img.isConnected){img.hidden=false;const fallback=holder.querySelector('.annual-review-signature-name');if(fallback)fallback.hidden=true;}};
   img.onerror=()=>{img.removeAttribute('src');img.hidden=true;const fallback=holder.querySelector('.annual-review-signature-name');if(fallback)fallback.hidden=false;};
   img.src=url;
  }catch(_){/* Keep the author's name if the protected asset is unavailable. */}
 }
 function previewRetrospective(grammarUnlocked=false,year=new Date().getFullYear()){
  return {year,stats:{completed:46,saved:186,guides:7,badges:2,grammarUnlocked:!!grammarUnlocked}};
 }
 async function load(db,id,completed,grammarUnlocked,milestones,awardCount=completed){
  async function count(table,key,value){try{const r=await db.from(table).select('id',{head:true,count:'exact'}).eq('student_id',id).eq(key,value);return r.error||r.count==null?null:r.count;}catch(_){return null;}}
  // The word table uses a compound key rather than a separate ID.
  async function saved(){try{const r=await db.from('word_of_day_answers').select('day_index',{head:true,count:'exact'}).eq('student_id',id).eq('answer','nao_uso');return r.error||r.count==null?null:r.count;}catch(_){return null;}}
  const [savedCount,guides]=await Promise.all([saved(),grammarUnlocked?count('grammar_material_status','status','estudado'):null]);
  return {completed,saved:savedCount,guides,grammarUnlocked,badges:completed==null?null:milestones.filter(m=>awardCount>=m.threshold).length};
 }
 async function yearly(db,id,grammarUnlocked){
  try{const {data,error}=await db.from('student_retrospectives').select('year,stats').eq('student_id',id).eq('published',true).order('year',{ascending:false}).limit(1);if(error||!data?.length)return null;return {year:data[0].year,stats:{...data[0].stats,grammarUnlocked:grammarUnlocked&&data[0].stats.grammarUnlocked}};}catch(_){return null;}
 }
 window.StudentJourney={duration,metrics,render,retrospectiveCard,mountRetrospective,loadRetrospectiveSignature,previewRetrospective,load,yearly};
})();
