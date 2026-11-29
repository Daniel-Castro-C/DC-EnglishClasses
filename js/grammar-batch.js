/* One CEFR sublevel at a time. PT/EN pairs are matched by unit identifier or exact normalized title, never by list order. */
(function(global){
 'use strict';
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const fileKey=f=>JSON.stringify([f.name,f.size,f.lastModified]);
 function titleFromFile(name){
  return String(name||'').replace(/\.[^.]+$/,'').replace(/^(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English)\s*[-_:–—]\s*/i,'').replace(/(?:\s*\((?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s)\)|\s*[-_–—]\s*(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s))$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
 }
 function pairKey(file){
  const title=titleFromFile(file.name),unit=title.match(/\b(?:unit|unidade)\s*([0-9]+(?:[.-][0-9]+)*)\b/i);
  return unit?'unit:'+unit[1].split(/[.-]/).map(Number).join('.'):'title:'+normalize(title);
 }
 const levels={basico:['A1','A2'],intermediario:['B1','B2'],avancado:['C1']};
 function newDraft(level){return {level,sublevel:levels[level][0],rows:[],english:[],message:'',busy:false};}
 function addFiles(draft,files,english=false){
  if(draft.busy)return;
  if(english&&draft.level!=='basico')return;
  const accepted=[...files].filter(f=>f.size>0&&(draft.level!=='basico'||/\.pdf$/i.test(f.name)));
  let added=0;
  for(const f of accepted){
   const key=fileKey(f);
   if(english){if(!draft.english.some(v=>fileKey(v)===key)){draft.english.push(f);added++;}}
   else if(!draft.rows.some(v=>fileKey(v.file)===key)){draft.rows.push({file:f,title:titleFromFile(f.name),english:null,youtube:'',error:'',key});added++;}
  }
  if(draft.level==='basico')autoPair(draft);
  draft.message=accepted.length<files.length?'Arquivos vazios ou incompatíveis ignorados. No Básico, use PDFs.':added?'Revise os títulos e os arquivos antes de enviar.':'Nenhum novo arquivo adicionado.';
 }
 function autoPair(draft){
  const used=new Set(draft.rows.map(r=>r.english).filter(Boolean));
  for(const row of draft.rows){
   if(row.english)continue;
   const key=pairKey(row.file);
   const candidates=draft.english.filter(f=>!used.has(fileKey(f))&&pairKey(f)===key);
   const sources=draft.rows.filter(r=>!r.english&&pairKey(r.file)===key);
   if(candidates.length===1&&sources.length===1){row.english=fileKey(candidates[0]);used.add(row.english);}
  }
 }
 function validation(draft,existing=[]){
  if(!levels[draft.level]?.includes(draft.sublevel))return 'Selecione um nível válido.';
  if(!draft.rows.length)return 'Adicione pelo menos um arquivo.';
  const titles=new Set(existing.filter(r=>r.level===draft.level&&r.sublevel===draft.sublevel).map(r=>normalize(r.title))),paired=new Set();
  for(const row of draft.rows){
   const title=normalize(row.title);
   if(!title)return 'Informe um título para cada material.';
   if(titles.has(title))return 'Título repetido neste nível: '+row.title+'. Revise antes de enviar.';
   titles.add(title);
   if(row.youtube.trim()){
    try{const url=new URL(row.youtube.trim());if(!['https:','http:'].includes(url.protocol))throw Error('invalid');}
    catch{return 'Link inválido em '+row.title+'. Use um endereço http:// ou https://.';}
   }
   if(draft.level==='basico'){
    if(!row.english||!draft.english.some(f=>fileKey(f)===row.english))return 'Escolha a versão em inglês de '+row.title+'.';
    if(paired.has(row.english))return 'O mesmo arquivo em inglês não pode ser vinculado a dois guias.';
    paired.add(row.english);
   }
  }
  if(draft.level==='basico'&&draft.english.some(f=>!paired.has(fileKey(f))))return 'Há arquivos em inglês sem par. Vincule-os aos guias correspondentes ou remova-os da seleção.';
  return '';
 }
 function pathFor(level,id,lang,file){return 'grammar/'+level+'/'+id+'_'+lang+'_'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-160);}
 async function publishRow(draft,row,{storage,insert,lookup,uuid=()=>crypto.randomUUID()}){
  const id=uuid(),planned=[],en=draft.english.find(f=>fileKey(f)===row.english),main=pathFor(draft.level,id,'main',row.file),english=en?pathFor(draft.level,id,'en',en):null;
  let inserting=false;
  try{
   for(const [path,file] of [[main,row.file],...(english?[[english,en]]:[])]){
    planned.push(path);const result=await storage.upload(path,file,{upsert:false});if(result.error)throw result.error;
   }
   inserting=true;
   const result=await insert({id,level:draft.level,sublevel:draft.sublevel,title:row.title.trim(),file_path:main,file_path_en:english,youtube_link:row.youtube.trim()||null});
   if(result.error)throw result.error;
   return {ok:true};
  }catch(error){
   if(inserting){
    // A connection can fail after INSERT committed. Never remove a potentially published guide.
    try{const result=await lookup(id);if(result.error)throw result.error;if(result.data)return {ok:true};}
    catch{return {ok:false,error:'Não foi possível confirmar o cadastro. Confira a lista antes de tentar novamente.'};}
   }
   try{if(planned.length){const cleanup=await storage.remove(planned);if(cleanup.error)throw cleanup.error;}}
   catch{return {ok:false,error:'Falha no envio; não foi possível confirmar a limpeza dos arquivos. Verifique o armazenamento.'};}
   return {ok:false,error:'Não foi possível enviar este material. Tente novamente.'};
  }
 }
 async function publish(draft,services,onProgress=()=>{}){
  const rows=[...draft.rows],failed=[];let success=0;
  for(let i=0;i<rows.length;i++){
   const row=rows[i];onProgress(i+1,rows.length);
   const result=await publishRow(draft,row,services);
   if(result.ok){
    success++;draft.rows=draft.rows.filter(r=>r!==row);
    if(row.english)draft.english=draft.english.filter(f=>fileKey(f)!==row.english);
   }else{row.error=result.error;failed.push(row);}
  }
  return {success,failed};
 }
 global.GrammarBatch={newDraft,addFiles,autoPair,titleFromFile,pairKey,fileKey,validation,publishRow,publish,levels};
})(window);
