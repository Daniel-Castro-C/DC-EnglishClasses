/* Versioned, plain-data native reports. No HTML from JSON is ever trusted. */
(function(global){
 'use strict';
 const criteria=['Communication','Accuracy','Vocabulary','Listening'];
 const ranks=['Not assessed','Needs support','Emerging','Developing','Consistent','Strong'];
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clean=(s,max=500)=>{if(s==null)return '';if(typeof s!=='string')throw Error('Expected text');s=s.trim();if(s.length>max)throw Error('Text exceeds '+max+' characters');return s};
 const list=(v,max)=>{if(v==null)return [];if(!Array.isArray(v)||v.length>max)throw Error('Too many items (max '+max+')');return v};
 const unitCode=s=>String(s??'').match(/^(?:Unit\s+)?(\d+\.\d+)(?:\s|$)/i)?.[1]||'';
 function blank(){return {schema_version:1,highlight:'',review:[],vocabulary:[],pronunciation:[],assessment:Object.fromEntries(criteria.map(k=>[k,null])),next_step:'',homework:[],manual_homework:'',writing:null};}
 // A Highlight is praise, never just a general reminder. Legacy generated copy
 // is recognized so existing test reports benefit without overwriting teacher observations.
 function highlightFor(r){
  const entered=r.highlight?.trim();
  const legacy='Every class is an opportunity to build confidence in English. Keep practicing and applying what you learn.';
  const legacyScore=criteria.some(k=>entered===k+' was your strongest area in today’s assessment. Keep building on that strength.');
  if(entered&&entered!==legacy&&!legacyScore)return entered;
  const scores=r.assessment||{};
  const high=criteria.filter(k=>scores[k]>=4);
  if(high.length===4&&high.every(k=>scores[k]===scores[high[0]])){
   return scores[high[0]]===5?'Excellent work! You demonstrated strong performance across all four assessed skills.':'Well done! You demonstrated consistent performance across all four assessed skills.';
  }
  if(high.length){
   const top=Math.max(...high.map(k=>scores[k])),best=high.filter(k=>scores[k]===top);
   if(best.length===1)return 'Well done! '+best[0]+' was your strongest area in today’s assessment.';
   const names=best.map(k=>k.toLowerCase());
   const joined=names.length===2?names.join(' and '):names.slice(0,-1).join(', ')+' and '+names.at(-1);
   return 'Great job with your '+joined+'! These were your strongest areas in today’s assessment.';
  }
  return 'Well done for taking the time to practise your English today!';
 }
 function normalize(raw,materials,{manual=false}={}){
  if(!raw||raw.schema_version!==1)throw Error('Unsupported report format (schema_version must be 1).');
  const r=blank();r.highlight=clean(raw.highlight,600);
  for(const k of criteria){let v=raw.assessment?.[k];if(v===undefined)v=raw.assessment?.[{Communication:'Speaking',Accuracy:'Grammar'}[k]];if(v==null||v===0)v=null;if(v!==null&&(!Number.isInteger(v)||v<1||v>5))throw Error('Invalid score: '+k);r.assessment[k]=v}
  r.review=list(raw.review,2).map(v=>{const mode=v.mode==='correction'?'correction':'topic',topic=clean(v.topic,120),explanation=clean(v.explanation,600),original=clean(v.original,300),correction=clean(v.correction,300);if(!topic&&!explanation&&!original&&!correction)return null;if(!topic||!explanation)throw Error('Review requires a topic and explanation.');if(mode==='correction'&&(!original||!correction))throw Error('A specific correction requires both sentences.');return {mode,topic,explanation,original:mode==='correction'?original:'',correction:mode==='correction'?correction:'',examples:mode==='topic'?list(v.examples,2).map(x=>clean(x,300)).filter(Boolean):[],units:list(v.units,2).map(x=>({unit:unitCode(x.unit)})).filter(x=>x.unit)}}).filter(Boolean);
  r.vocabulary=list(raw.vocabulary,3).map(v=>({term:clean(v.term,160),definition:clean(v.definition,500),example:clean(v.example,500)})).filter(x=>x.term);
  r.pronunciation=list(raw.pronunciation,2).map(v=>({word:clean(v.word,160),hint:clean(v.hint,240),ipa:clean(v.ipa,160)})).filter(x=>x.word);
  r.next_step=clean(raw.next_step,400);r.manual_homework=clean(raw.manual_homework,600);
  const used=new Set();
  r.homework=list(raw.homework,2).map(u=>{const unit=unitCode(u.unit);const matches=materials.filter(m=>unitCode(m.title)===unit&&(!u.material_id||m.id===u.material_id));if(matches.length!==1)throw Error('Unit '+unit+' is unavailable or ambiguous. Remove or select an existing unit.');if(used.has(unit))throw Error('Duplicate homework unit '+unit);used.add(unit);if(!manual&&!r.review.some(x=>x.units.some(y=>y.unit===unit)))throw Error('Automatic homework must match a Review topic.');const m=matches[0];return {unit,material_id:m.id,title:m.title,sublevel:m.sublevel==='C1'?'C1+':m.sublevel||'',book:m.book||null}}); 
  if(raw.writing&&clean(raw.writing.prompt,300))r.writing={prompt:clean(raw.writing.prompt,300),instruction:clean(raw.writing.instruction,400),word_of_day:clean(raw.writing.word_of_day,100)};
  r.highlight=highlightFor(r);return r;
 }
 function enabled(){return document.body?.dataset.portalIdentity==='2027'}
 const iconPaths={highlight:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/>',review:'<path d="M12 6.5C9 4.5 6 4.5 3 5.5v14c3-1 6-1 9 1 3-2 6-2 9-1v-14c-3-1-6-1-9 1Zm0 0v14"/>',vocabulary:'<path d="M5 4h12a2 2 0 0 1 2 2v14l-5-3-5 3V8H5a2 2 0 1 1 0-4Z"/>',pronunciation:'<rect x="9" y="2.5" width="6" height="13" rx="3"/><path d="M5.5 10.5v2a6.5 6.5 0 0 0 13 0v-2M12 19v3M9 22h6"/>',performance:'<path d="M3 20h18M6 17v-5m6 5V5m6 12V9"/>',next:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',homework:'<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="m8 12 2 2 5-5m-7 8h8"/>',writing:'<path d="m4 20 4-1L20 7l-4-4L4 15l-1 6zM14 5l4 4M10 21h11"/>'};
 function section(k,title,body){return `<section class="pr-card pr-${k}"><h2><span class="pr-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[k]}</svg></span>${title}</h2>${body}</section>`}
 function render(r,{preview=false,progress={},submission=null,saved=new Set()}={}){
  const btn=(label,action,i='')=>`<button type="button" class="btn-ghost" data-pr-action="${action}" data-index="${i}" ${preview?'disabled':''}>${label}</button>`;
  const reviews=r.review.length?r.review.map(x=>`<div class="pr-review-item"><strong>${esc(x.topic)}</strong>${x.mode==='correction'?`<div class="pr-correction"><small>What you said</small><p class="pr-wrong">${esc(x.original)}</p><small>A better way to say it</small><p class="pr-right">${esc(x.correction)}</p></div>`:''}<p>${esc(x.explanation)}</p>${x.examples.length?'<small>Examples</small>'+x.examples.map(e=>'<p>'+esc(e)+'</p>').join(''):''}</div>`).join(''):'<p>Nothing specific to review today. Keep up the good work!</p>';
  const vocab=r.vocabulary.map((v,i)=>`<div class="pr-item"><div><strong>${esc(v.term)}</strong><p>${esc(v.definition)}</p><small>${esc(v.example)}</small></div>${btn(saved.has(v.term)?'Saved ✓':'Save +','save-word',i)}</div>`).join('')||'<p>Nothing to review here. Good job!</p>';
  const pro=r.pronunciation.map(v=>`<div class="pr-item"><div><strong>${esc(v.word)}</strong><p>${esc(v.hint)}</p><small>${esc(v.ipa)}</small></div><a class="resource-action" target="_blank" rel="noopener" href="https://youglish.com/pronounce/${encodeURIComponent(v.word)}/english">Listen</a></div>`).join('')||'<p>Nothing to review here. Good job!</p>';
  const assessment='<div class="pr-assessment">'+criteria.map(k=>{let n=r.assessment[k];return `<div><strong>${k}</strong><span>${ranks[n||0]}</span>${n?`<div class="pr-track" aria-label="${n} of 5"><i style="width:${20*n}%"></i></div>`:''}</div>`}).join('')+'</div>';
  const hw=r.homework.length||r.manual_homework? (r.homework.length?'<p>Review the assigned units and complete the practice.</p>':'')+r.homework.map((u,i)=>`<div class="pr-item"><div><small>${u.book?'Book '+esc(u.book)+' · ':''}${esc(u.sublevel==='C1'?'C1+':u.sublevel)}</small><strong>${esc(u.title)}</strong></div>${btn('Open unit','guide',i)}</div>`).join('')+(r.manual_homework?'<p>'+esc(r.manual_homework)+'</p>':'')+btn(progress.homework_done?'Completed ✓':'Mark as completed','homework'):'<p>No homework assigned in this class.</p>';
  let writing='';if(r.writing){writing=section('writing','Writing Practice',`<p>${esc(r.writing.prompt)}</p>${r.writing.instruction?'<p>'+esc(r.writing.instruction)+'</p>':''}${r.writing.word_of_day?`<p class="pr-challenge"><small>Challenge: use the word of the day in your text.</small><br><a target="_blank" rel="noopener" href="https://www.thefreedictionary.com/${encodeURIComponent(r.writing.word_of_day)}">${esc(r.writing.word_of_day)}</a></p>`:''}${submission?`<p>${submission.status==='corrected'?'Correction ready — view in Aprimorando a Escrita.':'Awaiting correction'}</p><a href="recursos.html?s=texto">My submitted texts</a>`:`<details><summary>Write your response</summary><textarea data-pr-writing maxlength="2000" placeholder="Write here..." ${preview?'disabled':''}></textarea><p class="small-note">30–2,000 characters</p>${btn('Submit to Daniel','submit-writing')}</details>`}`)}
  return `<div class="pr-report"><div class="pr-label">Class feedback</div>${section('highlight','Highlight','<p>'+esc(highlightFor(r))+'</p>')}${section('review','Review',reviews)}<div class="pr-cluster">${section('vocabulary','Vocabulary',vocab)}${section('pronunciation','Pronunciation',pro)}</div>${section('performance','Performance Overview',assessment)}<div class="pr-label">After class</div>${r.next_step?section('next','Your Next Step','<p>'+esc(r.next_step)+'</p>'):''}${section('homework','Homework',hw)}${writing}<div class="pr-actions">${btn(progress.reviewed?'Reviewed ✓':'Mark as reviewed','reviewed')}</div></div>`;
 }
 // Native dialog clicks on the backdrop are retargeted to the dialog itself.
 // Require both start and end outside the actual box, so dragging text out or
 // clicking the dialog's own padding never closes it.
 function bindBackdrop(dialog,onClose){
  let beganOutside=false;
  const outside=e=>{const b=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)};
  dialog.addEventListener('pointerdown',e=>{beganOutside=outside(e)});
  dialog.addEventListener('pointercancel',()=>{beganOutside=false});
  dialog.addEventListener('click',e=>{const close=beganOutside&&outside(e);beganOutside=false;if(close)onClose()});
 }
 function printReport(dialog){
  if(!dialog?.open||!dialog.querySelector('.pr-report'))return;
  const body=document.body,oldTitle=document.title,heading=dialog.querySelector('.pr-editor-head p')?.textContent.trim();
  const cleanup=()=>{body.classList.remove('pr-printing');dialog.classList.remove('pr-print-target');document.title=oldTitle;window.removeEventListener('afterprint',cleanup)};
  body.classList.add('pr-printing');dialog.classList.add('pr-print-target');
  document.title='Performance Report'+(heading?' - '+heading:'');
  window.addEventListener('afterprint',cleanup,{once:true});
  try{window.print()}catch(error){cleanup();throw error}
 }
 const api={criteria,ranks,esc,blank,normalize,highlightFor,unitCode,enabled,render,bindBackdrop,printReport};
 global.PortalPerformance=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);

