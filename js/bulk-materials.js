/* ZIP (stored entries, UTF-8) built locally. Only authenticated, authorized paths are fetched. */
(function(global){
 'use strict';
 const MAX=0xffffffff,encoder=new TextEncoder();
 const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
 function crc32(bytes){let crc=MAX;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^MAX)>>>0;}
 function safePart(value,fallback='Arquivo'){
  let name=String(value||'').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').replace(/^[.\s]+|[.\s]+$/g,'').slice(0,150).replace(/[.\s]+$/g,'');
  if(!name)name=fallback;
  if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))name='_'+name;
  return name;
 }
 function extension(path){return String(path||'').match(/\.([a-z0-9]{1,10})$/i)?.[0]||'';}
 function fileName(title,path){const ext=extension(path),name=safePart(title||String(path).split('/').pop().replace(/^\d+_/,''));return ext&&!name.toLowerCase().endsWith(ext.toLowerCase())?name+ext:name;}
 function distinct(entries){
  const names=new Set(),out=[],seen=new Set();
  for(const entry of entries){
   if(!entry.path)continue;
   const parts=(entry.folders||[]).map(v=>safePart(v,'Materiais')),base=fileName(entry.title,entry.path),key=JSON.stringify([entry.path,parts,base]);
   if(seen.has(key))continue;seen.add(key);
   const ext=extension(base),stem=ext?base.slice(0,-ext.length):base;
   let name=[...parts,base].join('/'),i=2;
   while(names.has(name.toLocaleLowerCase('en-US')))name=[...parts,stem+' ('+i+++')'+ext].join('/');
   names.add(name.toLocaleLowerCase('en-US'));out.push({...entry,name});
  }
  return out;
 }
 // One filename rule for signed downloads and ZIP entries. Preserve the actual
 // stored extension, use the registered lesson title and never infer ownership
 // from the storage path (a collective file can have several recipients).
 const materialLabels={ppt:'Slides',ex:'Exercícios',rep:'Relatório de desempenho',pdf:'PDF'};
 function lessonTitle(value){
  const title=String(value||'').trim(),number=title.match(/^(?:Class|Aula)\s*#?\s*(\d+)$/i);
  return number?'Class #'+number[1].replace(/^0+(?=\d)/,''):title||'Aula sem título';
 }
 function lessonMaterialTitle(lesson,resource,recipient){
  const title=safePart(lessonTitle(lesson?.title),'Aula sem título').slice(0,45);
  const type=materialLabels[resource?.type]||'Material';
  const person=safePart(String(recipient||'').trim(),'Aluno').slice(0,60);
  return title+' - '+type+' - '+person;
 }
 function lessonMaterialEntries(lesson,recipient){
  const resources=(lesson?.resources||[]).filter(r=>r.file_path);
  // Stable order makes collision suffixes identical across views and reloads.
  const sorted=resources.slice().sort((a,b)=>String(a.file_path).localeCompare(String(b.file_path),'en')||String(a.id||'').localeCompare(String(b.id||''),'en'));
  const names=distinct(sorted.map(r=>({path:r.file_path,title:lessonMaterialTitle(lesson,r,recipient),resource:r})));
  const key=r=>JSON.stringify([r.file_path,lessonMaterialTitle(lesson,r,recipient)]);
  const byKey=new Map(names.map(e=>[key(e.resource),e.name]));
  return resources.map(r=>({path:r.file_path,title:byKey.get(key(r)),resource:r}));
 }
 function lessonMaterialFilename(lesson,resource,recipient){
  if(!resource?.file_path)return '';
  const entries=lessonMaterialEntries(lesson,recipient);
  return entries.find(e=>e.resource===resource||resource.id&&e.resource.id===resource.id)?.title||
   fileName(lessonMaterialTitle(lesson,resource,recipient),resource.file_path);
 }
 function lessonEntries(lessons,{studentId,groupId,studentNames,studentName}={}){
  return (lessons||[]).filter(l=>l.archived_year==null&&(!studentId||l.student_id===studentId)&&(!groupId||l.group_id===groupId)).flatMap(l=>{
   const recipient=studentNames?.[l.student_id]||(studentId===l.student_id?studentName:null)||'Aluno';
   const folders=[...(studentNames?[studentNames[l.student_id]||l.student_id]:[]),[l.lesson_date,l.title,l.topic].filter(Boolean).join(' - ')||'Aula sem data'];
   return lessonMaterialEntries(l,recipient).map(({path,title})=>({path,title,folders}));
  });
 }
 // Windows-compatible titles: replace punctuation unavailable in filenames without changing the catalog title.
 function grammarFilename(material,path){
  if(!material||!path||(path!==material.file_path&&path!==material.file_path_en))throw Error('Grammar material not found');
  const title=String(material.title||'').trim();
  if(!title)throw Error('Grammar title missing');
  return fileName(title.replace(/:\s*/g,' - ').replace(/\//g,' - ')+(material.file_path_en?(path===material.file_path_en?' - EN':' - PT'):''),path);
 }
 function grammarEntries(rows){
  return (rows||[]).flatMap(m=>[m.file_path,m.file_path_en].filter(Boolean).map(path=>({path,title:grammarFilename(m,path),folders:[m.sublevel==='C1'?'C1+':(m.sublevel||m.level)]})));
 }
 async function loadGrammar(client,level){
  const rows=[];
  for(let offset=0;;offset+=500){
   let query=client.from('grammar_materials').select('*');
   if(level)query=query.eq('level',level);
   const {data,error}=await query.order('created_at',{ascending:true}).order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;rows.push(...(data||[]));if((data||[]).length<500)return rows;
  }
 }
 function header(size){const bytes=new Uint8Array(size);return {bytes,view:new DataView(bytes.buffer)};}
 async function buildZip(entries,fetchBlob,onProgress=()=>{},{allowPartial=false,reportTitle='ARQUIVOS NAO INCLUIDOS.txt',reportIntro='Os arquivos abaixo não puderam ser baixados. Tente novamente ou fale com o professor.',onPartial=()=>{}}={}){
  entries=distinct(entries);
  if(!entries.length)throw Error('empty');
  if(entries.length>65535)throw Error('too-large');
  let offset=0,centralSize=0,count=0;const parts=[],central=[],failures=[],cache=new Map();
  for(let i=0;i<entries.length;i++){
   const e=entries[i];onProgress(i+1,entries.length);
   let blob,crc;
   try{
    if(!cache.has(e.path)){const data=await fetchBlob(e.path);if(!data||typeof data.arrayBuffer!=='function')throw Error('missing');if(data.size>MAX)throw Error('too-large');cache.set(e.path,{blob:data,crc:crc32(new Uint8Array(await data.arrayBuffer()))});}
    ({blob,crc}=cache.get(e.path));
   }catch(error){if(error.message==='too-large')throw error;failures.push(e.name);continue;}
   append(e.name,blob,crc);
  }
  function append(entryName,blob,crc){
   const name=encoder.encode(entryName);
   if(name.length>65535||blob.size>MAX||offset+30+name.length+blob.size>MAX)throw Error('too-large');
   const local=header(30),c=header(46);
   local.view.setUint32(0,0x04034b50,true);local.view.setUint16(4,20,true);local.view.setUint16(6,0x800,true);local.view.setUint16(12,33,true);local.view.setUint32(14,crc,true);local.view.setUint32(18,blob.size,true);local.view.setUint32(22,blob.size,true);local.view.setUint16(26,name.length,true);
   c.view.setUint32(0,0x02014b50,true);c.view.setUint16(4,20,true);c.view.setUint16(6,20,true);c.view.setUint16(8,0x800,true);c.view.setUint16(14,33,true);c.view.setUint32(16,crc,true);c.view.setUint32(20,blob.size,true);c.view.setUint32(24,blob.size,true);c.view.setUint16(28,name.length,true);c.view.setUint32(42,offset,true);
   parts.push(local.bytes,name,blob);central.push(c.bytes,name);offset+=30+name.length+blob.size;centralSize+=46+name.length;count++;
  }
  // Do not present a partial archive as a complete backup.
  if(failures.length){
   if(!allowPartial||!count){const error=Error('failed-files');error.files=failures;throw error;}
   let report=safePart(reportTitle),i=2;
   const used=new Set(entries.map(e=>e.name.toLowerCase()));
   while(used.has(report.toLowerCase()))report='('+i+++') '+safePart(reportTitle);
   const bytes=encoder.encode(reportIntro+'\n\n'+failures.join('\n')+'\n');
   if(count>=65535)throw Error('too-large');
   append(report,new Blob([bytes],{type:'text/plain;charset=utf-8'}),crc32(bytes));onPartial(failures.slice());
  }
  if(offset+centralSize+22>MAX)throw Error('too-large');
  const end=header(22);end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,count,true);end.view.setUint16(10,count,true);end.view.setUint32(12,centralSize,true);end.view.setUint32(16,offset,true);
  return new Blob([...parts,...central,end.bytes],{type:'application/zip'});
 }
 let busy=false;
 // Retry temporary network errors only. Missing/unauthorized objects are reported, never bypassed.
 function retryable(error){const status=Number(error?.statusCode||error?.status);return !status||status===408||status===429||status>=500;}
 async function fetchWithRetry(storage,path,{attempts=2,timeoutMs=45000,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  for(let attempt=0;attempt<attempts;attempt++){
   let timer;try{
    const result=await Promise.race([storage.download(path),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeoutMs)})]);
    if(result.error||!result.data)throw result.error||Error('missing');return result.data;
   }catch(error){if(attempt+1>=attempts||!retryable(error))throw error;}
   finally{clearTimeout(timer);}
   await pause(400*(attempt+1));
  }
 }
 const savedLinks=new WeakMap();
 function clearSaveLink(status){const previous=savedLinks.get(status);if(previous){URL.revokeObjectURL(previous);savedLinks.delete(status);}status.replaceChildren();}
 function showSaveLink(status,blob,filename,copy,failures){
  clearSaveLink(status);const href=URL.createObjectURL(blob);savedLinks.set(status,href);
  const notice=document.createElement('p');notice.textContent=failures.length?copy.partial+' ('+failures.length+')':copy.ready;status.appendChild(notice);
  const a=document.createElement('a');a.href=href;a.download=safePart(filename,'Materiais')+(failures.length?' - '+copy.partialSuffix:'')+'.zip';a.className='btn-dark-sm';a.textContent=copy.save;status.appendChild(a);
  // A real user click remains available even if the browser blocks async automatic downloads.
  // Keep the URL alive until the next request or page unload.
  return a;
 }
 const messages={pt:{button:'Baixar todos os materiais',loading:'Preparando',empty:'Não há materiais disponíveis para baixar.',failed:'Não foi possível baixar todos os materiais. Nenhum ZIP incompleto foi salvo. Tente novamente.',large:'O conjunto excede o limite do ZIP. Baixe por aluno ou nível.',success:'Arquivo ZIP pronto.',ready:'ZIP pronto. Se o download não iniciar, clique no botão abaixo.',partial:'Alguns arquivos não puderam ser incluídos. O ZIP contém os materiais disponíveis e uma lista dos ausentes.',partialSuffix:'arquivos disponíveis',save:'Salvar ZIP',reportTitle:'ARQUIVOS NAO INCLUIDOS.txt',reportIntro:'Os arquivos abaixo não puderam ser baixados. Tente novamente ou fale com o professor.'},en:{button:'Download all materials',loading:'Preparing',empty:'No materials available to download.',failed:'Could not download all materials. No incomplete ZIP was saved. Please try again.',large:'The archive exceeds the ZIP size limit. Download by student or level.',success:'ZIP file ready.',ready:'ZIP ready. If the download does not start, click below.',partial:'Some files could not be included. The ZIP contains the available materials and a list of missing files.',partialSuffix:'available files',save:'Save ZIP',reportTitle:'FILES NOT INCLUDED.txt',reportIntro:'The following files could not be downloaded. Please try again or contact your teacher.'}};
 function display(lang){return messages[lang]||messages.pt;}
 async function download(button,entriesOrLoader,filename,{storage,lang='pt',onSuccess,allowPartial=false,status=null}={}){
  if(busy)return false;
  busy=true;const copy=display(lang),original=button.textContent;button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=copy.loading+'…';
  try{
   if(status)clearSaveLink(status);
   let failures=[];
   const entries=typeof entriesOrLoader==='function'?await entriesOrLoader():entriesOrLoader;
   const blob=await buildZip(entries,path=>fetchWithRetry(storage,path),(i,n)=>{button.textContent=copy.loading+' '+i+'/'+n+'…';},{allowPartial,reportTitle:copy.reportTitle,reportIntro:copy.reportIntro,onPartial:files=>{failures=files;}});
   if(status){const a=showSaveLink(status,blob,filename,copy,failures);if(!failures.length)a.click();}
   else{const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=safePart(filename,'Materiais')+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);}
   if(onSuccess&&!failures.length)try{await onSuccess();}catch{};
   return true;
  }catch(error){portalAlert(error.message==='empty'?copy.empty:error.message==='too-large'?copy.large:copy.failed+(error.files?.length?' ('+error.files.length+')':''));return false;}
  finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy');button.textContent=original;}
 }
 global.BulkMaterials={safePart,fileName,distinct,lessonMaterialFilename,lessonEntries,grammarFilename,grammarEntries,loadGrammar,buildZip,download,display,fetchWithRetry};
})(window);
