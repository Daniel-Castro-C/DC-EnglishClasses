/* Shared metric renderer: current portal tokens, no change of visual identity. */
(function(){
 'use strict';
 const words={pt:{journey:'Minha jornada',classes:'Aulas realizadas',time:'Tempo em aula',saved:'Palavras salvas',guides:'Guias de Gramática estudados',badges:'Marcos alcançados',year:'Retrospectiva',yearDesc:'Sua evolução neste ano'},en:{journey:'My journey',classes:'Lessons completed',time:'Learning time',saved:'Saved words',guides:'Grammar Guides studied',badges:'Milestones reached',year:'Year in review',yearDesc:'Your progress this year'}};
 function duration(count){if(count==null)return '—';const mins=Math.max(0,Math.trunc(Number(count)||0))*50;return String(Math.floor(mins/60))+'h'+String(mins%60).padStart(2,'0')+'m';}
 function text(n){return n==null?'—':String(Math.max(0,Math.trunc(Number(n)||0)));}
 function metrics({completed=null,saved=null,guides=null,badges=null,grammarUnlocked=false},lang='pt',annual=false){
  const labels=words[lang]||words.pt;
  return [[labels.classes,text(completed)],[labels.time,duration(completed)],[annual?(lang==='en'?'New words saved':'Novas palavras salvas'):labels.saved,text(saved)],...(grammarUnlocked?[[labels.guides,text(guides)]]:[]),[labels.badges,text(badges)]];
 }
 function render(stats,lang='pt',year=null,studentName=''){
  if(year!=null)return retrospectiveCard(stats,lang,year,studentName);
  const l=words[lang]||words.pt;
  return '<section class="student-journey-panel"><h2>'+l.journey+'</h2>'+'<div class="student-journey-grid">'+metrics(stats,lang).map(([label,value])=>'<div class="student-journey-card"><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div></section>';
 }
 // The annual review has a distinct celebratory design, not the ordinary dashboard grid.
 const annualCopy={pt:{title:'Sua jornada de inglês',access:'Acessar sua retrospectiva',quote:'Cada conversa leva você um passo adiante.',close:'Voltar à home',congratulations:'Parabéns pela sua evolução!',signature:'Assinatura de Daniel Castro',share:'Compartilhar retrospectiva',download:'Baixar imagem',preparing:'Preparando imagem…',downloaded:'Imagem pronta para publicar nos Stories ou no feed.',shareError:'Não foi possível abrir o compartilhamento. Use Baixar imagem.',exportError:'Não foi possível preparar a imagem. Abra a retrospectiva novamente para tentar.',privacy:'Compartilhe sua evolução como imagem. Nenhum dado é publicado automaticamente.'},en:{title:'Your English Journey',access:'Open your year in review',quote:'Every conversation takes you one step further.',close:'Back to home',congratulations:'Congratulations on your progress!',signature:'Daniel Castro’s signature',share:'Share year in review',download:'Download image',preparing:'Preparing image…',downloaded:'Image ready to post to Stories or your feed.',shareError:'Could not open sharing. Use Download image.',exportError:'Could not prepare the image. Reopen your review to try again.',privacy:'Share your progress as an image. Nothing is posted automatically.'}};
 function annualYear(raw){const year=Number(raw);return Number.isInteger(year)&&year>=2000&&year<=2100?year:null;}
 function firstName(value){return typeof value==='string'?value.trim().split(/\s+/u)[0]||'':'';}
 function reviewTitleLines(lang,studentName,year){
  const name=firstName(studentName),copy=annualCopy[lang]||annualCopy.pt;
  return name?(lang==='en'?[name+'’s English journey','in '+year]:['A jornada de '+name,'no inglês em '+year]):[copy.title+' '+year];
 }
 function reviewTitle(lang,studentName,year){return reviewTitleLines(lang,studentName,year).join(' ');}
 function safeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
 function identity(){
  if(typeof document==='undefined')return '2026';
  return (document.body?.dataset.portalIdentity||document.body?.dataset.identity)==='2027'||(typeof location!=='undefined'&&location.pathname.includes('/visit/'))?'2027':'2026';
 }
 function logoSource(brand=identity()){
  if(brand!=='2027')return 'icon-512.png';
  return typeof location!=='undefined'&&location.pathname.includes('/visit/')?'signature-mark-reversa.svg':'landing/signature-mark-reversa.svg';
 }
 function syncReviewLogos(){
  document.querySelectorAll('.annual-review-logo').forEach(img=>{const src=logoSource();if(img.getAttribute('src')!==src)img.src=src;});
 }
 if(typeof document!=='undefined')document.addEventListener('portal-brand-updated',syncReviewLogos);
 function retrospectiveCard(stats,lang='pt',rawYear,studentName=''){
  const year=annualYear(rawYear);if(!year||!stats)return '';
  const copy=annualCopy[lang]||annualCopy.pt;
  return '<section class="annual-review-card"><header><img class="annual-review-logo" src="'+logoSource()+'" alt="Logo D.C. English Classes" width="68" height="68"><p class="annual-review-brand">D.C. ENGLISH CLASSES</p><h2>'+reviewTitleLines(lang,studentName,year).map(safeHtml).join('<br>')+'</h2></header><div class="annual-review-metrics">'+metrics(stats,lang,true).map(([label,value])=>'<div class="annual-review-metric"><strong>'+value+'</strong><span>'+label+'</span></div>').join('')+'</div><footer><p>'+copy.quote+'</p><p class="annual-review-congratulations">'+copy.congratulations+'</p><div class="annual-review-signature"><img class="annual-review-signature-image" alt="'+copy.signature+'" width="176" height="43" hidden><span class="annual-review-signature-name">Daniel Castro</span></div></footer></section>';
 }
 function mountRetrospective(holder,result,lang='pt',db=null,studentName=''){
  if(!holder)return;
  // Remove an open modal cleanly if the preview was withdrawn.
  const previous=holder.querySelector('dialog[open]');if(previous)previous.close();
  holder.replaceChildren();
  const year=annualYear(result?.year);if(!year||!result?.stats)return;
  const copy=annualCopy[lang]||annualCopy.pt;
  const name=firstName(studentName||result.studentName);
  holder.innerHTML='<button type="button" class="annual-review-launch" aria-haspopup="dialog"><span aria-hidden="true" class="annual-review-symbol">✦</span><span>'+copy.access+' '+year+'</span><span class="annual-review-arrow" aria-hidden="true">→</span></button><dialog class="annual-review-dialog" aria-label="'+safeHtml(reviewTitle(lang,name,year))+'">'+retrospectiveCard(result.stats,lang,year,name)+'<div class="annual-review-share-bar"><button type="button" class="annual-review-share" disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 15V3m-5 5 5-5 5 5M5 13v7h14v-7" stroke-linecap="round" stroke-linejoin="round"/></svg>'+copy.share+'</button><button type="button" class="annual-review-download" disabled>'+copy.download+'</button></div><p class="annual-review-share-note" role="status" aria-live="polite">'+copy.privacy+'</p><form method="dialog"><button type="submit" class="annual-review-close">'+copy.close+'</button></form></dialog>';
  const button=holder.querySelector('.annual-review-launch'),dialog=holder.querySelector('dialog');
  const shareButton=dialog.querySelector('.annual-review-share'),downloadButton=dialog.querySelector('.annual-review-download'),status=dialog.querySelector('.annual-review-share-note');
  let prepared=null,revision=0,preparingBrand=null;
  async function prepare(){
   if(!shareButton||!downloadButton||!status)return;
   const version=++revision,brand=identity();preparingBrand=brand;prepared=null;shareButton.disabled=downloadButton.disabled=true;status.textContent=copy.preparing;
   try{
    const signature=await loadRetrospectiveSignature(dialog,db);
    const blob=await exportRetrospective(result.stats,lang,year,brand,signature,name);
    if(version!==revision||!dialog.open)return;
    prepared={blob,brand,filename:'retrospectiva-dc-'+year+'.png',file:typeof File==='function'?new File([blob],'retrospectiva-dc-'+year+'.png',{type:'image/png'}):null};
    shareButton.disabled=downloadButton.disabled=false;status.textContent=copy.privacy;
   }catch(_){if(version===revision&&dialog.open)status.textContent=copy.exportError;}finally{if(version===revision)preparingBrand=null;}
  }
  function download(){
   if(!prepared||prepared.brand!==identity())return;
   const url=URL.createObjectURL(prepared.blob),a=document.createElement('a');a.href=url;a.download=prepared.filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent=copy.downloaded;
  }
  shareButton?.addEventListener('click',async()=>{
   if(!prepared||prepared.brand!==identity())return;
   // Image is prepared before the click: native sharing needs transient user activation.
   const files=prepared.file?[prepared.file]:[];
   let supported=false;try{supported=files.length>0&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files});}catch(_){}
   if(!supported){download();return;}
   try{await navigator.share({files});}catch(error){if(error?.name!=='AbortError')status.textContent=copy.shareError;}
  });
  downloadButton?.addEventListener('click',download);
  const brandChanged=()=>{if(dialog.open&&prepared?.brand!==identity()&&preparingBrand!==identity())prepare();};
  button.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();if(shareButton)prepare();else loadRetrospectiveSignature(dialog,db);if(typeof document!=='undefined')document.addEventListener('portal-brand-updated',brandChanged);}});
  dialog.addEventListener('close',()=>{revision++;prepared=null;preparingBrand=null;if(typeof document!=='undefined')document.removeEventListener('portal-brand-updated',brandChanged);if(button.isConnected)button.focus();});
 }
 // Reuse the private, authenticated signature asset already used by the welcome letter.
 // Never expose the source image in repository files, public demos or persistent browser storage.
 let signatureRequest=null;
 async function loadRetrospectiveSignature(holder,db){
  const img=holder?.querySelector('.annual-review-signature-image');
  if(!img||!db?.storage)return;
  if(img.getAttribute('src'))return img.getAttribute('src');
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
   img.src=url;return url;
  }catch(_){/* Keep the author's name if the protected asset is unavailable. */}
 }
 // Create an original, brand-matched Story (1080 × 1920), entirely on the device.
 // Only the displayed first name and aggregate statistics are drawn: no surname, email, URL or ID.
 function imageFor(src){
  if(!src)return Promise.resolve(null);
  return new Promise(resolve=>{
   const img=new Image();const timer=setTimeout(()=>resolve(null),5000);
   img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);resolve(null);};img.src=src;
  });
 }
 function fitText(ctx,value,x,y,maxWidth,size,color,weight='600',family='sans-serif'){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+family;
  while(ctx.measureText(value).width>maxWidth&&size>16){size-=2;ctx.font=weight+' '+size+'px '+family;}
  ctx.fillText(value,x,y);
 }
 function containImage(ctx,img,x,y,w,h){
  const ratio=Math.min(w/img.naturalWidth,h/img.naturalHeight),dw=img.naturalWidth*ratio,dh=img.naturalHeight*ratio;
  ctx.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
 }
 async function exportRetrospective(stats,lang,rawYear,brand=identity(),signature=null,studentName=''){
  const year=annualYear(rawYear);if(!year||!stats)throw Error('Invalid review');
  const copy=annualCopy[lang]||annualCopy.pt,modern=brand==='2027';
  const palette=modern?{top:'#1E3D2F',end:'#102D21',line:'#6E907B',muted:'#DDE7E1',accent:'#D0BE9C'}:{top:'#1A2A49',end:'#101D34',line:'#56749A',muted:'#C0D9F4',accent:'#A2C8EC'};
  const [logo,sign]=await Promise.all([imageFor(logoSource(brand)),imageFor(signature)]);
  if(!logo)throw Error('Logo unavailable');
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1920;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  const gradient=ctx.createLinearGradient(0,0,1080,1920);gradient.addColorStop(0,palette.top);gradient.addColorStop(1,palette.end);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,1920);
  ctx.strokeStyle=palette.line;ctx.lineWidth=2;ctx.strokeRect(64,205,952,1510);
  ctx.textAlign='center';ctx.textBaseline='middle';
  // Reuse the official square marks rather than stretching the horizontal wordmark.
  if(modern){containImage(ctx,logo,450,245,180,136);}else{ctx.save();ctx.beginPath();ctx.roundRect?ctx.roundRect(472,245,136,136,22):ctx.rect(472,245,136,136);ctx.clip();containImage(ctx,logo,472,245,136,136);ctx.restore();}
  const sans=modern?'Manrope, Arial, sans-serif':'"IBM Plex Sans", Arial, sans-serif',serif=modern?'"DM Serif Display", Georgia, serif':'"Libre Baskerville", Georgia, serif';
  fitText(ctx,'D.C. ENGLISH CLASSES',540,425,800,32,palette.accent,'700',sans);
  const name=firstName(studentName);
  if(name){
   // Keep the personalized title legible on the vertical image, including longer first names.
   const lines=reviewTitleLines(lang,studentName,year);
   fitText(ctx,lines[0],540,510,850,55,'#FFFFFF','600',serif);
   fitText(ctx,lines[1],540,590,850,55,'#FFFFFF','600',serif);
  }else{
   fitText(ctx,copy.title,540,510,850,55,'#FFFFFF','600',serif);
   fitText(ctx,String(year),540,595,850,88,'#FFFFFF','700',sans);
  }
  const line=y=>{ctx.strokeStyle=palette.line;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(132,y);ctx.lineTo(948,y);ctx.stroke();};
  line(670);
  const values=metrics(stats,lang,true),rows=Math.ceil(values.length/2),spacing=rows===3?178:247,first=rows===3?760:815;
  values.forEach(([label,value],index)=>{
   const centered=index===values.length-1&&values.length%2===1,x=centered?540:index%2===0?330:750,y=first+Math.floor(index/2)*spacing;
   fitText(ctx,value,x,y,centered?800:390,83,'#FFFFFF','700',sans);
   fitText(ctx,label,x,y+66,centered?800:380,31,palette.muted,'500',sans);
  });
  line(1290);
  fitText(ctx,copy.quote,540,1370,870,36,'#FFFFFF','400',serif);
  fitText(ctx,copy.congratulations,540,1450,870,38,palette.accent,'700',sans);
  if(sign){
   // Invert the protected signature pixels, as the on-screen review does, including on Safari.
   const tinted=document.createElement('canvas');tinted.width=sign.naturalWidth;tinted.height=sign.naturalHeight;
   const ink=tinted.getContext('2d');ink.drawImage(sign,0,0);
   const pixels=ink.getImageData(0,0,tinted.width,tinted.height);
   for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=255-pixels.data[i];pixels.data[i+1]=255-pixels.data[i+1];pixels.data[i+2]=255-pixels.data[i+2];}
   ink.putImageData(pixels,0,0);
   const scale=Math.min(340/tinted.width,116/tinted.height),w=tinted.width*scale,h=tinted.height*scale;
   ctx.drawImage(tinted,540-w/2,1510+(116-h)/2,w,h);
  }else fitText(ctx,'Daniel Castro',540,1575,800,37,palette.muted,'600',serif);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG unavailable')),'image/png'));
 }
 function previewRetrospective(grammarUnlocked=false,year=new Date().getFullYear()){
  return {year,studentName:'Alex',stats:{completed:46,saved:186,guides:7,badges:2,grammarUnlocked:!!grammarUnlocked}};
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
 window.StudentJourney={duration,metrics,reviewTitle,identity,logoSource,exportRetrospective,render,retrospectiveCard,mountRetrospective,loadRetrospectiveSignature,previewRetrospective,load,yearly};
})();
