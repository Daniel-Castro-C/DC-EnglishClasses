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
 function lessonEntries(lessons,{studentId,groupId,studentNames}={}){
  return (lessons||[]).filter(l=>l.archived_year==null&&(!studentId||l.student_id===studentId)&&(!groupId||l.group_id===groupId)).flatMap(l=>{
   const folders=[...(studentNames?[studentNames[l.student_id]||l.student_id]:[]),[l.lesson_date,l.title,l.topic].filter(Boolean).join(' - ')||'Aula sem data'];
   return (l.resources||[]).filter(r=>r.file_path).map(r=>({path:r.file_path,title:r.name,folders}));
  });
 }
 function grammarEntries(rows){
  return (rows||[]).flatMap(m=>[m.file_path&&{path:m.file_path,title:m.title+(m.file_path_en?' - PT':''),folders:[m.sublevel||m.level]},m.file_path_en&&{path:m.file_path_en,title:m.title+' - EN',folders:[m.sublevel||m.level]}].filter(Boolean));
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
 async function buildZip(entries,fetchBlob,onProgress=()=>{}){
  entries=distinct(entries);
  if(!entries.length)throw Error('empty');
  if(entries.length>65535)throw Error('too-large');
  let offset=0,centralSize=0;const parts=[],central=[],failures=[],cache=new Map();
  for(let i=0;i<entries.length;i++){
   const e=entries[i];onProgress(i+1,entries.length);
   let blob,crc;
   try{
    if(!cache.has(e.path)){const data=await fetchBlob(e.path);if(!data||typeof data.arrayBuffer!=='function')throw Error('missing');if(data.size>MAX)throw Error('too-large');cache.set(e.path,{blob:data,crc:crc32(new Uint8Array(await data.arrayBuffer()))});}
    ({blob,crc}=cache.get(e.path));
   }catch(error){if(error.message==='too-large')throw error;failures.push(e.name);continue;}
   const name=encoder.encode(e.name);
   if(name.length>65535||blob.size>MAX||offset+30+name.length+blob.size>MAX)throw Error('too-large');
   const local=header(30),c=header(46);
   local.view.setUint32(0,0x04034b50,true);local.view.setUint16(4,20,true);local.view.setUint16(6,0x800,true);local.view.setUint16(12,33,true);local.view.setUint32(14,crc,true);local.view.setUint32(18,blob.size,true);local.view.setUint32(22,blob.size,true);local.view.setUint16(26,name.length,true);
   c.view.setUint32(0,0x02014b50,true);c.view.setUint16(4,20,true);c.view.setUint16(6,20,true);c.view.setUint16(8,0x800,true);c.view.setUint16(14,33,true);c.view.setUint32(16,crc,true);c.view.setUint32(20,blob.size,true);c.view.setUint32(24,blob.size,true);c.view.setUint16(28,name.length,true);c.view.setUint32(42,offset,true);
   parts.push(local.bytes,name,blob);central.push(c.bytes,name);offset+=30+name.length+blob.size;centralSize+=46+name.length;
  }
  // Do not present a partial archive as a complete backup.
  if(failures.length){const error=Error('failed-files');error.files=failures;throw error;}
  if(offset+centralSize+22>MAX)throw Error('too-large');
  const end=header(22);end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,entries.length,true);end.view.setUint16(10,entries.length,true);end.view.setUint32(12,centralSize,true);end.view.setUint32(16,offset,true);
  return new Blob([...parts,...central,end.bytes],{type:'application/zip'});
 }
 let busy=false;
 const messages={pt:{button:'Baixar todos os materiais',loading:'Preparando',empty:'Não há materiais disponíveis para baixar.',failed:'Não foi possível baixar todos os materiais. Nenhum ZIP incompleto foi salvo. Tente novamente.',large:'O conjunto excede o limite do ZIP. Baixe por aluno ou nível.',success:'Arquivo ZIP pronto.'},en:{button:'Download all materials',loading:'Preparing',empty:'No materials available to download.',failed:'Could not download all materials. No incomplete ZIP was saved. Please try again.',large:'The archive exceeds the ZIP size limit. Download by student or level.',success:'ZIP file ready.'}};
 function display(lang){return messages[lang]||messages.pt;}
 async function download(button,entriesOrLoader,filename,{storage,lang='pt',onSuccess}={}){
  if(busy)return false;
  busy=true;const copy=display(lang),original=button.textContent;button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=copy.loading+'…';
  try{
   const entries=typeof entriesOrLoader==='function'?await entriesOrLoader():entriesOrLoader;
   const blob=await buildZip(entries,async path=>{const {data,error}=await storage.download(path);if(error||!data)throw error||Error('missing');return data;},(i,n)=>{button.textContent=copy.loading+' '+i+'/'+n+'…';});
   const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=safePart(filename,'Materiais')+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);
   if(onSuccess)try{await onSuccess();}catch{};
   return true;
  }catch(error){portalAlert(error.message==='empty'?copy.empty:error.message==='too-large'?copy.large:copy.failed+(error.files?.length?' ('+error.files.length+')':''));return false;}
  finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy');button.textContent=original;}
 }
 global.BulkMaterials={safePart,fileName,distinct,lessonEntries,grammarEntries,loadGrammar,buildZip,download,display};
})(window);
