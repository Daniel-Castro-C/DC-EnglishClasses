/* One CEFR sublevel at a time. PT/EN pairs are matched by unit identifier or exact normalized title, never by list order. */
(function(global){
 'use strict';
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const fileKey=f=>JSON.stringify([f.name,f.size,f.lastModified]);
 // Unit number ranges from the grammar guide curriculum (C1+ is displayed as C1).
 const verifiedTitles=Object.freeze({'V1-CH1-U1.1':'Parts of Speech'});
 function codedFile(name){
  const stem=String(name||'').replace(/\.pdf$/i,'').trim();
  if(!/^V\d+\s*-\s*CH/i.test(stem))return null;
  const m=stem.match(/^V(\d+)\s*-\s*CH(\d+)\s*-\s*U(\d+\.\d+)\s*[-–—]\s*(EN|PT(?:-BR)?)\s*[-–—]\s*([A-Z]+)$/i);
  if(!m||!/\.pdf$/i.test(name))return {error:'Formato de código inválido'};
  if(m[5].toUpperCase()!=='STD')return {error:'Versão diferente de STD (aluno)'};
  const unit=m[3].split('.').map(Number).join('.'),[chapter,part]=unit.split('.').map(Number);
  if(chapter<1||chapter>45||part<1||+m[1]<1||+m[2]<1||chapter===10&&part>4||chapter===20&&part>3||chapter===29&&part>5||chapter===37&&part>4||chapter===45&&part>5)return {error:'Unidade fora da numeração prevista'};
  const code='V'+Number(m[1])+'-CH'+Number(m[2])+'-U'+unit;
  const sublevel=chapter<=10?'A1':chapter<=20?'A2':chapter<=29?'B1':chapter<=37?'B2':'C1';
  return {code,unit,sublevel,language:m[4].toUpperCase().startsWith('PT')?'PT':'EN',topic:verifiedTitles[code]||''};
 }
 function rowTitle(meta){return 'Unit '+meta.unit+' - '+meta.topic;}
 function validCodedTitle(row){return !row.meta||row.title.trim().startsWith('Unit '+row.meta.unit+' - ')&&row.title.trim().slice(('Unit '+row.meta.unit+' - ').length).trim().length>0;}
 function titleFromFile(name){
  const meta=codedFile(name);if(meta&&!meta.error)return rowTitle(meta);
  return String(name||'').replace(/\.[^.]+$/,'').replace(/^(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English)\s*[-_:–—]\s*/i,'').replace(/(?:\s*\((?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s)\)|\s*[-_–—]\s*(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s))$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
 }
 function pairKey(file){
  const meta=codedFile(file.name);if(meta&&!meta.error)return 'code:'+meta.code;
  const title=titleFromFile(file.name),unit=title.match(/\b(?:unit|unidade)\s*([0-9]+(?:[.-][0-9]+)*)\b/i);
  return unit?'unit:'+unit[1].split(/[.-]/).map(Number).join('.'):'title:'+normalize(title);
 }
 const levels={basico:['A1','A2'],intermediario:['B1','B2'],avancado:['C1']};
 function newDraft(level){return {level,sublevel:levels[level][0],rows:[],english:[],message:'',busy:false};}
 function addFiles(draft,files,english=false){
  if(draft.busy)return;
  if(english&&draft.level!=='basico')return;
  let added=0;const rejected=[];
  const filesList=[...files];
  for(const f of filesList){
   const meta=codedFile(f.name);
   const reject=reason=>rejected.push(f.name+': '+reason);
   if(!f.size||draft.level==='basico'&&!/\.pdf$/i.test(f.name)){reject('arquivo vazio ou incompatível');continue;}
   if(meta?.error){reject(meta.error);continue;}
   if(meta&&!levels[draft.level].includes(meta.sublevel)){reject('pertence ao nível '+meta.sublevel);continue;}
   if(meta&&meta.sublevel!==draft.sublevel){reject('pertence ao nível '+meta.sublevel+' (selecionado: '+draft.sublevel+')');continue;}
   if(meta&&draft.level!=='basico'&&meta.language!=='EN'){reject('este nível utiliza a versão EN');continue;}
   const key=fileKey(f),useEnglish=draft.level==='basico'&&(meta?meta.language==='EN':english);
   if(useEnglish){
    if(!draft.english.some(v=>fileKey(v)===key)){
     if(meta&&draft.english.some(v=>codedFile(v.name)?.code===meta.code)){reject('versão EN repetida');continue;}
     draft.english.push(f);added++;
    }
   }else if(!draft.rows.some(v=>fileKey(v.file)===key)){
    if(meta&&draft.rows.some(v=>v.meta?.code===meta.code)){reject('unidade repetida');continue;}
    draft.rows.push({file:f,title:meta?rowTitle(meta):titleFromFile(f.name),meta,english:null,youtube:'',error:'',key});added++;
   }
  }
  if(draft.level==='basico')autoPair(draft);
  draft.rows.sort((a,b)=>a.meta&&b.meta?a.meta.unit.localeCompare(b.meta.unit,undefined,{numeric:true}):a.meta?-1:b.meta?1:0);
  draft.message=(added?'Revise os títulos e os arquivos antes de enviar.':'Nenhum novo arquivo adicionado.')+(rejected.length?' Ignorados: '+rejected.join(' • '):'');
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
  const units=new Set(),titles=new Set(existing.filter(r=>r.level===draft.level&&r.sublevel===draft.sublevel).map(r=>normalize(r.title))),paired=new Set();
  for(const row of draft.rows){
   const title=normalize(row.title);
   if(row.meta&&row.meta.sublevel!==draft.sublevel)return 'A unidade '+row.meta.unit+' pertence ao nível '+row.meta.sublevel+'.';
   if(!validCodedTitle(row))return 'Complete o título da unidade '+row.meta.unit+' com o tema correto (mantenha a numeração).';
   if(row.meta&&units.has(row.meta.unit))return 'Unidade repetida: '+row.meta.unit+'.';
   if(row.meta)units.add(row.meta.unit);
   if(row.meta&&existing.some(r=>r.level===draft.level&&r.sublevel===draft.sublevel&&new RegExp('^Unit '+row.meta.unit.replace('.','\\.')+'(?:\\s|$)','i').test(r.title)))return 'Unidade já cadastrada: '+row.meta.unit+'.';
   if(!title)return 'Informe um título para cada material.';
   if(titles.has(title))return 'Título repetido neste nível: '+row.title+'. Revise antes de enviar.';
   titles.add(title);
   if(row.youtube.trim()){
    try{const url=new URL(row.youtube.trim());if(!['https:','http:'].includes(url.protocol))throw Error('invalid');}
    catch{return 'Link inválido em '+row.title+'. Use um endereço http:// ou https://.';}
   }
   if(draft.level==='basico'){
    if(!row.english||!draft.english.some(f=>fileKey(f)===row.english))return 'Escolha a versão em inglês de '+row.title+'.';
    const enFile=draft.english.find(f=>fileKey(f)===row.english),enMeta=codedFile(enFile.name);
    if(enMeta?.error||enMeta&&enMeta.sublevel!==draft.sublevel||((row.meta||enMeta)&&(!row.meta||!enMeta||row.meta.code!==enMeta.code)))return 'As versões PT e EN precisam ter o mesmo código de unidade.';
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
 global.GrammarBatch={codedFile,newDraft,addFiles,autoPair,titleFromFile,pairKey,fileKey,validation,publishRow,publish,levels};
})(window);
