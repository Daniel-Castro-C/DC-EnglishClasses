/* Administrative integrity checks. No data is changed by a scan. */
(function(global){
 'use strict';
 const esc=v=>escapeHtml(String(v??''));
 const labels={ppt:'Slides',pdf:'PDF',ex:'Exercícios',rep:'Relatório de desempenho'};
 const element=id=>document.getElementById(id);
 const formatTime=value=>value?new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—';
 let latest=null,flight=null,scanVersion=0;
 async function rpc(client,name,args={}){const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
 function summarize(rows,files,checkedAt=new Date().toISOString()){
  const paths=new Set(files.map(f=>f.path));
  const refs=rows.filter(r=>r.file_path&&r.lesson&&r.lesson.archived_year==null);
  const missing=refs.filter(r=>!paths.has(r.file_path));
  return {total:refs.length,healthy:refs.length-missing.length,missing,checked_at:checkedAt,daily_checked_at:null};
 }
 // Fallback enables the preview against the current database without applying a
 // production migration. Only existing administrator-only inventory and RLS are used.
 async function fallback(client,inventory,people){
  const rows=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await client.from('resources').select('id,lesson_id,name,type,file_path,lessons!inner(id,student_id,title,topic,lesson_date,archived_year)').is('lessons.archived_year',null).order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;
   for(const r of data||[]){const lesson=r.lessons;rows.push({...r,lesson,student:people.find(s=>s.id===lesson.student_id)?.full_name||'Aluno não listado'});}
   if((data||[]).length<500)break;
  }
  const inv=inventory||await rpc(client,'portal_admin_storage_inventory');
  if(!Array.isArray(inv?.files))throw Error('Inventário indisponível.');
  return summarize(rows,inv.files);
 }
 async function scan(client,{inventory=null,people=[],force=false}={}){
  if(!force&&latest&&Date.now()-Date.parse(latest.checked_at)<300000)return latest;
  if(!force&&flight)return flight;
  const version=++scanVersion;
  const promise=(async()=>{
   let result;
   try{result=await rpc(client,'portal_admin_material_integrity');}
   catch(e){
    if(!['PGRST202','42883'].includes(e?.code))throw e;
    result=await fallback(client,inventory,people);
   }
   if(!Array.isArray(result?.missing)||!Number.isFinite(Number(result.total)))throw Error('Resultado da verificação inválido.');
   if(version===scanVersion)latest=result;
   return result;
  })();
  flight=promise;
  try{return await promise;}finally{if(flight===promise)flight=null;}
 }
 function candidates(row,files){
  // No automatic relinking, and never offer a different student's report.
  const prefix=row.lesson.student_id+'/'+row.lesson.id+'/';
  return files.filter(f=>f.path.startsWith(prefix)&&f.path!==row.file_path&&!f.pending&&f.eligible&&f.links?.length===0);
 }
 async function repair(client,row,{mode,file,path,inventory}={}){
  const current=await rpc(client,'portal_admin_storage_inventory');
  if(!Array.isArray(current?.files))throw Error('Inventário indisponível.');
  if(current.files.some(f=>f.path===row.file_path))throw Error('O arquivo voltou a existir. Atualize a verificação.');
  const storage=client.storage.from('materiais');
  let next=path;
  if(mode==='upload'){
   if(!file||!file.size)throw Error('Selecione um arquivo válido.');
   next=row.lesson.student_id+'/'+row.lesson.id+'/'+crypto.randomUUID()+'_'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
   const {error}=await storage.upload(next,file,{upsert:false});if(error)throw error;
  }else if(mode==='link'){
   if(!candidates(row,current.files).some(f=>f.path===next))throw Error('Arquivo não elegível. Atualize a lista.');
  }else if(mode!=='unlink')throw Error('Operação inválida.');
  // Compare original reference. Do not delete a newly uploaded file on an
  // ambiguous response: it may already have been committed.
  let query=mode==='unlink'?client.from('resources').delete():client.from('resources').update({file_path:next});
  const {data,error}=await query.eq('id',row.id).eq('lesson_id',row.lesson.id).eq('file_path',row.file_path).select('id').single();
  if(error||!data)throw error||Error('O vínculo mudou. Atualize a verificação.');
  latest=null;
  return true;
 }
 function card(label,value){return '<div class="box ye-kpi"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';}
 function rowTitle(r){return [r.lesson.title,r.lesson.topic].filter(Boolean).join(' — ');}
 function render(target,result,inventory){
  if(!target?.isConnected)return;
  const missing=result.missing,percent=Number(result.total)?(100*Number(result.healthy)/Number(result.total)).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'—';
  target.innerHTML='<h3>Integridade dos materiais</h3><p class="small-note">Verificação das referências a arquivos das aulas não consolidadas no Supabase. Não modifica nem exclui materiais.</p>'+
   '<div class="ye-grid">'+card('Materiais verificados',result.total)+card('Materiais íntegros',result.healthy)+card('Inconsistências',missing.length)+card('Índice de integridade',percent)+'</div>'+
   '<p><strong>Proteção contra exclusão:</strong> arquivos vinculados não podem ser apagados diretamente pelo portal. A limpeza autorizada remove primeiro os vínculos.</p>'+
   '<p class="small-note">Última verificação: '+esc(formatTime(result.checked_at))+(result.daily_checked_at?' · Última verificação diária: '+esc(formatTime(result.daily_checked_at)):'')+'</p>'+
   '<button type="button" class="btn-ghost" data-integrity-refresh>Verificar integridade agora</button>'+
   '<p role="status" aria-live="polite" data-integrity-feedback></p>'+
   (missing.length?'<details open><summary><strong>'+missing.length+' inconsistência(s) encontrada(s)</strong></summary>'+missing.map((r,i)=>'<div class="resource-row" style="align-items:flex-start;flex-wrap:wrap"><div class="resource-info"><div class="name">'+esc(r.student)+'</div><div class="desc">'+esc(rowTitle(r))+' · '+esc(r.lesson.lesson_date||'')+'</div><div>'+esc(r.name||labels[r.type]||'Material')+'</div><small>Arquivo não encontrado no armazenamento</small></div><button type="button" class="btn-ghost" data-integrity-correct="'+i+'">Corrigir</button><button type="button" class="btn-ghost" data-integrity-details="'+i+'">Detalhes</button><div data-integrity-editor="'+i+'" style="width:100%" hidden></div></div>').join('')+'</details>':'<p role="status">Nenhuma inconsistência encontrada.</p>');
  target.querySelector('[data-integrity-refresh]').onclick=()=>mount(target,null,true);
  target.querySelectorAll('[data-integrity-details]').forEach(btn=>btn.onclick=()=>{
   const i=Number(btn.dataset.integrityDetails),r=missing[i],editor=target.querySelector('[data-integrity-editor="'+i+'"]');editor.hidden=!editor.hidden;
   editor.innerHTML='<p class="small-note" style="overflow-wrap:anywhere">'+esc(r.file_path)+'</p><button type="button" class="btn-ghost" data-open-lesson>Acessar perfil do aluno</button>';
   editor.querySelector('[data-open-lesson]').onclick=()=>openStudent(r.lesson.student_id);
  });
  target.querySelectorAll('[data-integrity-correct]').forEach(btn=>btn.onclick=()=>{
   const i=Number(btn.dataset.integrityCorrect),r=missing[i],editor=target.querySelector('[data-integrity-editor="'+i+'"]');editor.hidden=false;
   const choices=candidates(r,inventory?.files||[]);
   editor.innerHTML='<div class="box"><p>Como deseja corrigir?</p><label>Enviar arquivo correto<input type="file" data-integrity-file></label><button type="button" class="btn-dark-sm" data-repair="upload">Enviar e substituir</button>'+
    '<label>Vincular arquivo existente na pasta desta aula<select data-integrity-path><option value="">Selecione um arquivo</option>'+choices.map(f=>'<option value="'+esc(f.path)+'">'+esc(f.path.split('/').at(-1))+'</option>').join('')+'</select></label><button type="button" class="btn-ghost" data-repair="link" '+(choices.length?'':'disabled')+'>Vincular arquivo existente</button>'+
    '<button type="button" class="btn-ghost ye-danger" data-repair="unlink">Remover referência inválida</button><p class="small-note">Nenhuma outra aula será alterada.</p><p role="status" data-repair-feedback></p></div>';
   editor.querySelectorAll('[data-repair]').forEach(action=>action.onclick=async()=>{
    const mode=action.dataset.repair,file=editor.querySelector('[data-integrity-file]').files[0],path=editor.querySelector('[data-integrity-path]').value,feedback=editor.querySelector('[data-repair-feedback]');
    if(mode==='upload'&&!file){feedback.textContent='Selecione o arquivo correto.';return;}
    if(mode==='link'&&!path){feedback.textContent='Selecione um arquivo.';return;}
    if(!await portalConfirm((mode==='unlink'?'Remover somente a referência inválida de ': 'Corrigir o material de ')+r.student+' — '+rowTitle(r)+'?'))return;
    editor.querySelectorAll('button,input,select').forEach(e=>e.disabled=true);feedback.textContent='Processando…';
    try{await repair(sb,r,{mode,file,path,inventory});await mount(target,null,true);void home(element('crm-material-integrity'));}
    catch(e){feedback.textContent=e.message||'Não foi possível corrigir. Atualize a verificação.';editor.querySelectorAll('button,input,select').forEach(e=>e.disabled=false);if(!choices.length)editor.querySelector('[data-repair="link"]').disabled=true;}
   });
  });
 }
 async function mount(target,inventory=null,force=true){
  if(!target?.isConnected)return;
  target.innerHTML='<h3>Integridade dos materiais</h3><p role="status">Verificando referências…</p>';
  try{
   const result=await scan(sb,{inventory,people:students,force});
   const inv=inventory||await rpc(sb,'portal_admin_storage_inventory');
   if(target.isConnected)render(target,result,inv);
  }catch(e){if(target.isConnected){target.innerHTML='<h3>Integridade dos materiais</h3><p role="alert">Não foi possível verificar a integridade. Nenhum resultado foi presumido.</p><button type="button" class="btn-ghost">Tentar novamente</button>';target.querySelector('button').onclick=()=>mount(target,null,true);}}
 }
 async function home(target){
  if(!target?.isConnected)return;
  try{const result=await scan(sb,{people:students});if(!target.isConnected)return;target.hidden=!result.missing.length;target.innerHTML=result.missing.length?'<div class="crm-panel-head"><div><h3>Integridade dos materiais</h3><p class="crm-muted">'+result.missing.length+' material(is) precisa(m) da sua atenção.</p></div><button type="button" class="btn-ghost">Revisar</button></div>':'';if(result.missing.length)target.querySelector('button').onclick=()=>PortalYearEnd.storage();}
  catch{if(target.isConnected){target.hidden=false;target.textContent='Integridade dos materiais: verificação indisponível.';}}
 }
 global.PortalMaterialIntegrity={summarize,candidates,repair,scan,mount,home,invalidate(){latest=null;scanVersion++;flight=null;}};
})(window);
