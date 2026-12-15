/* Live administrative tools. No production mutation happens on page load or preview. */
(function(){
 'use strict';
 const checkpoints=new Map(),groupCheckpoints=new Map();
 let cleanupRunning=null;
 let ready=false,inventory=null,selected=new Set(),filters={owner:'',kind:'',scope:'',query:'',size:'',order:''};
 const esc=x=>escapeHtml(String(x??''));
 const bytes=n=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(Number(n||0)/1e6)+' MB';
 const validNumber=x=>x!==''&&Number.isInteger(Number(x))&&Number(x)>=0&&Number(x)<=10000;
 const root=()=>document.getElementById('main-content');
 const id=x=>document.getElementById(x);
 const notice=(msg,el=id('ye-status'))=>{if(el?.isConnected)el.textContent=msg;};
 const kpi=(label,value)=>'<div class="box ye-kpi"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
 const header=(title,subtitle)=>'<div class="topline"><h1>'+title+'</h1></div><p class="small-note">'+subtitle+'</p>';
 const errorText=e=>e?.message||'Operação indisponível. Tente novamente.';
 async function rpc(name,args={}){const {data,error}=await sb.rpc(name,args);if(error)throw error;return data;}
 async function load(){
  const results=await Promise.all([sb.from('portal_history_checkpoints').select('student_id,year,last_number,completed,award_floor').order('year',{ascending:false}),sb.from('portal_group_history_checkpoints').select('group_id,year,last_number').order('year',{ascending:false})]);
  if(results.some(x=>x.error)){ready=false;return false;}
  checkpoints.clear();groupCheckpoints.clear();
  for(const h of results[0].data||[])if(!checkpoints.has(h.student_id))checkpoints.set(h.student_id,h);
  for(const h of results[1].data||[])if(!groupCheckpoints.has(h.group_id))groupCheckpoints.set(h.group_id,h);
  ready=true;return true;
 }
 function checkpointFor(ctx){const h=ctx?.group?groupCheckpoints.get(ctx.group.id):checkpoints.get(ctx?.members?.[0]?.id);return h?{...h,cutoff:String(h.year+1)+'-01-01'}:null;}
 function isClosed(student,date){const h=checkpoints.get(student);return !!(h&&date&&date<String(h.year+1)+'-01-01');}
 function closedContext(ctx,date){return ctx?.group?!!(checkpointFor(ctx)&&date<checkpointFor(ctx).cutoff)||ctx.members.some(s=>isClosed(s.id,date)):isClosed(ctx?.members?.[0]?.id,date);}
 function open(view){currentStudent=null;currentView=view;renderNav();root().innerHTML='<div class="box">Carregando...</div>';}
 async function storage(scope=''){
  open('storage');selected.clear();filters={owner:'',kind:'',scope,query:'',size:'',order:''};await flushDeletedFiles({silent:true});await refreshInventory();
 }
 async function refreshInventory(){
  const target=root();try{inventory=await rpc('portal_admin_storage_inventory');window.PortalMaterialIntegrity?.invalidate();if(currentView==='storage'&&target.isConnected)renderStorage();}catch(e){if(currentView==='storage')target.innerHTML=header('Gerenciamento de armazenamento','Uso real do Supabase Storage.')+'<p role="alert">'+esc(errorText(e))+'</p><button class="btn-ghost" onclick="PortalYearEnd.storage()">Tentar novamente</button>';}
 }
 const fileKind=f=>[...new Set(f.links.length?f.links.map(x=>x.type):[/\.pptx?$/i.test(f.path)?'ppt':/\.pdf$/i.test(f.path)?'pdf':'ex'])];
 const fileOwners=f=>[...new Set(f.links.map(x=>x.group||x.student||'Aluno'))];
 const archived=f=>f.links.length>0&&f.links.every(x=>x.archived_year!=null);
 const selectable=f=>f.eligible&&!f.pending;
 // The inventory's links array only describes lessons. Require server eligibility
 // too, so active guides, requests and other protected files never appear as orphans.
 const orphan=f=>f.links.length===0&&selectable(f);
 const sizeMatches=(f,size)=>{const n=Number(f.bytes);return !size||(size==='lt1'?n<1e6:size==='1to5'?n>=1e6&&n<5e6:size==='5to10'?n>=5e6&&n<10e6:n>=10e6);};
 // Registered lesson links represent published lessons; consolidation is a
 // separate year-end restriction and must not be confused with completion.
 const scopeMatches=(f,scope)=>{
  switch(scope){
   case '':return true;
   case 'eligible':return selectable(f);
   case 'realized':return f.links.length>0;
   case 'archived':return archived(f);
   case 'orphan':return orphan(f);
   case 'no-lessons':return f.links.length===0;
   case 'protected-other':return f.links.length===0&&!f.eligible&&!f.pending;
   default:return false;
  }
 };
 const scopeLabels=[['eligible','Disponíveis para exclusão'],['realized','De aulas realizadas'],['orphan','Sem uso no portal'],['no-lessons','Sem vínculo com aulas'],['protected-other','Arquivos protegidos de outros módulos']];
 const scopeHelp={
  '':'Mostra todos os arquivos do inventário de materiais, inclusive os protegidos.',
  eligible:'Somente arquivos que podem ser selecionados para exclusão, conforme as regras do servidor.',
  realized:'Materiais vinculados a aulas cadastradas, incluindo as já consolidadas. Exibir não significa autorizar a exclusão.',
  archived:'Filtro do encerramento do ano: somente arquivos vinculados exclusivamente a aulas consolidadas.',
  orphan:'Arquivos sem vínculo com aulas e elegíveis para exclusão pelas regras do servidor.',
  'no-lessons':'Todos os arquivos sem vínculo com aulas, inclusive protegidos e com exclusão pendente.',
  'protected-other':'Arquivos sem vínculo com aulas bloqueados para exclusão, como comunicados, guias em uso, solicitações, correções ou uploads ainda protegidos.'
 };
 const matching=f=>scopeMatches(f,filters.scope)&&sizeMatches(f,filters.size)&&(!filters.owner||fileOwners(f).includes(filters.owner))&&(!filters.kind||fileKind(f).includes(filters.kind))&&(!filters.query||[f.path,...f.links.map(x=>x.name)].join(' ').toLowerCase().includes(filters.query.toLowerCase()));
 const sortFiles=(a,b)=>filters.order==='desc'?Number(b.bytes)-Number(a.bytes):filters.order==='asc'?Number(a.bytes)-Number(b.bytes):Number(selectable(b))-Number(selectable(a))||Number(b.bytes)-Number(a.bytes);
 const filterOptions=(items,value,allLabel='Todos')=>'<option value="">'+esc(allLabel)+'</option>'+items.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('');
 function renderStorage(){
  const files=inventory.files||[],buckets=inventory.buckets||[],rows=files.filter(matching).sort(sortFiles),pickedFiles=()=>files.filter(f=>selected.has(f.id)&&selectable(f)),picked=pickedFiles(),total=buckets.reduce((sum,b)=>sum+Number(b.bytes),0),pending=inventory.pending||[];
  const owners=[...new Set(files.flatMap(fileOwners))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  root().innerHTML='<div class="year-end-tools">'+header('Gerenciamento de armazenamento','Inventário real de objetos em todos os buckets. Cada arquivo físico é contado uma vez.')+
   '<div class="ye-grid">'+kpi('Armazenamento utilizado',bytes(total))+kpi('Arquivos armazenados',buckets.reduce((s,b)=>s+Number(b.files),0))+kpi('Arquivos elegíveis para limpeza',bytes(files.filter(selectable).reduce((s,f)=>s+Number(f.bytes),0)))+'</div>'+
   '<section class="box"><h3>Uso por bucket</h3>'+buckets.map(b=>'<div class="ye-line"><span>'+esc(b.bucket)+' · '+Number(b.files)+' arquivo(s)'+(Number(b.unknown_size)?' · '+b.unknown_size+' sem tamanho informado':'')+'</span><strong>'+bytes(b.bytes)+'</strong></div>').join('')+'<p class="small-note">O total usa os tamanhos registrados no Storage; não inclui banco de dados, tráfego ou limite contratual do plano.</p><button id="ye-refresh" class="btn-ghost">Atualizar armazenamento</button></section>'+
   (pending.length?'<section class="box"><h3>Exclusões aguardando confirmação do Storage</h3><p>'+pending.length+' arquivo(s). Os vínculos já foram retirados. Somente objetos com o mesmo identificador serão removidos.</p><button id="ye-retry" class="btn-ghost">Retomar exclusões pendentes</button></section>':'')+
   '<section class="box" id="ye-material-integrity" aria-live="polite"></section>'+
   '<section class="box"><h3>Arquivos de materiais</h3><div class="ye-fields"><label>Aluno ou turma<select id="ye-owner">'+filterOptions(owners.map(x=>[x,x]),filters.owner)+'</select></label><label>Tipo<select id="ye-kind">'+filterOptions([['ppt','Slides'],['pdf','PDF'],['ex','Exercícios'],['rep','Relatórios de desempenho']],filters.kind)+'</select></label><label>Status dos vínculos<select id="ye-scope" aria-describedby="ye-scope-help">'+filterOptions(filters.scope==='archived'?[...scopeLabels,['archived','Somente aulas consolidadas (encerramento do ano)']]:scopeLabels,filters.scope,'Todos os arquivos')+'</select></label><label>Pesquisar arquivo<input id="ye-query" value="'+esc(filters.query)+'" placeholder="Nome ou caminho"></label><label>Tamanho<select id="ye-size">'+filterOptions([['lt1','Menos de 1 MB'],['1to5','1 a menos de 5 MB'],['5to10','5 a menos de 10 MB'],['10plus','10 MB ou mais']],filters.size)+'</select></label><label>Ordenar por<select id="ye-order"><option value="" '+(!filters.order?'selected':'')+'>Elegíveis primeiro</option><option value="desc" '+(filters.order==='desc'?'selected':'')+'>Maior tamanho primeiro</option><option value="asc" '+(filters.order==='asc'?'selected':'')+'>Menor tamanho primeiro</option></select></label></div>'+
   '<p class="small-note" aria-live="polite">'+rows.length+' arquivo(s) encontrado(s) · '+bytes(rows.reduce((s,f)=>s+Number(f.bytes),0))+' no filtro atual.</p><p class="small-note" id="ye-scope-help">'+esc(scopeHelp[filters.scope]||'')+'</p>'+
   '<div class="ye-actions"><button class="btn-ghost" id="ye-select-all">Selecionar elegíveis filtrados</button><button class="btn-ghost" id="ye-clear">Limpar seleção</button><strong id="ye-selected-count">'+picked.length+' selecionado(s) · '+bytes(picked.reduce((s,f)=>s+Number(f.bytes),0))+'</strong></div>'+
   '<div class="ye-table"><table class="crm-table"><thead><tr><th>Selecionar</th><th>Arquivo</th><th>Aluno / turma</th><th>Tamanho</th><th>Vínculos</th></tr></thead><tbody>'+rows.map(f=>'<tr><td><input type="checkbox" data-ye-file="'+esc(f.id)+'" aria-label="Selecionar arquivo" '+(!selectable(f)?'disabled':'')+' '+(selected.has(f.id)?'checked':'')+'></td><td><strong>'+esc(f.links[0]?.name||f.path.split('/').at(-1))+'</strong><small>'+esc(f.path)+'</small></td><td>'+esc(fileOwners(f).join(' · ')||'Sem vínculo com aula')+'</td><td>'+bytes(f.bytes)+'</td><td>'+f.links.length+(f.links.length>1?' · compartilhado':'')+(archived(f)?' · consolidado':'')+(f.pending?' · pendente':!f.eligible?' · protegido':f.links.length===0?' · elegível sem vínculo':' · elegível')+'</td></tr>').join('')+(rows.length?'':'<tr><td colspan="5">Nenhum arquivo encontrado.</td></tr>')+'</tbody></table></div>'+
   '<p class="small-note">Arquivos com vínculos ativos de gramática, anexos de alunos e correções continuam protegidos. Arquivos antigos sem vínculo nessas categorias podem ser selecionados após 24 horas. O livro didático publicado, os comunicados e outros arquivos em uso permanecem protegidos. Exclusões realizadas pelo portal liberam espaço sem esperar 24 horas. Para limpar arquivos privados do Planejamento semanal, abra a Visão Geral e escolha a data da aula. Um arquivo compartilhado será removido de todos os seus vínculos. A exclusão dos materiais não altera aulas realizadas, numeração ou conquistas.</p>'+
   '<label class="ye-check"><input type="checkbox" id="ye-backup"> Realizei e conferi o backup local dos arquivos selecionados.</label><label>Digite EXCLUIR para confirmar<input id="ye-code" autocomplete="off" placeholder="EXCLUIR"></label><button id="ye-delete" class="btn-ghost ye-danger" '+(!picked.length?'disabled':'')+'>Excluir '+picked.length+' arquivo(s) permanentemente</button><p id="ye-status" role="status" aria-live="polite"></p></section></div>';
  void window.PortalMaterialIntegrity?.mount(id('ye-material-integrity'),inventory,false);
  for(const [key,name] of [['owner','owner'],['kind','kind'],['scope','scope'],['query','query'],['size','size']])id('ye-'+key).onchange=e=>{filters[name]=e.target.value;selected.clear();renderStorage();};
  id('ye-order').onchange=e=>{filters.order=e.target.value;renderStorage();};
  function updateSelection(){
   const picked=pickedFiles();
   root().querySelectorAll('[data-ye-file]').forEach(el=>{el.checked=!el.disabled&&selected.has(el.dataset.yeFile);});
   id('ye-selected-count').textContent=picked.length+' selecionado(s) · '+bytes(picked.reduce((s,f)=>s+Number(f.bytes),0));
   id('ye-delete').disabled=!picked.length;id('ye-delete').textContent='Excluir '+picked.length+' arquivo(s) permanentemente';
   id('ye-backup').checked=false;id('ye-code').value='';notice('');
  }
  root().querySelectorAll('[data-ye-file]').forEach(el=>el.onchange=()=>{el.checked?selected.add(el.dataset.yeFile):selected.delete(el.dataset.yeFile);updateSelection();});
  id('ye-select-all').onclick=()=>{rows.filter(selectable).forEach(f=>selected.add(f.id));updateSelection();};
  id('ye-clear').onclick=()=>{selected.clear();updateSelection();};id('ye-refresh').onclick=()=>{selected.clear();refreshInventory();};
  if(id('ye-retry'))id('ye-retry').onclick=async()=>{if(!await portalConfirm('Retomar apenas as exclusões já autorizadas e pendentes?'))return;id('ye-retry').disabled=true;try{await finishCleanup();await refreshInventory();}catch(e){notice(errorText(e));id('ye-retry').disabled=false;}};
  id('ye-delete').onclick=async()=>{
   const picked=pickedFiles();if(!picked.length)return;
   if(!id('ye-backup').checked||id('ye-code').value.trim()!=='EXCLUIR'){notice('Confirme o backup e digite EXCLUIR.');return;}
   if(!await portalConfirm('Excluir permanentemente '+picked.length+' arquivo(s) de todos os vínculos, incluindo os compartilhados? Esta ação não pode ser desfeita.'))return;
   const button=id('ye-delete');root().querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
   try{
    for(let i=0;i<picked.length;i+=100)await rpc('portal_admin_prepare_cleanup',{p_objects:picked.slice(i,i+100).map(f=>({id:f.id,path:f.path,link_ids:f.links.map(x=>x.id)})),p_backup:true,p_code:'EXCLUIR'});
    await finishCleanup();
    selected.clear();await refreshInventory();notice('Operação concluída. Confira se restaram exclusões pendentes.');
   }catch(e){selected.clear();await refreshInventory();notice('Operação interrompida: '+errorText(e)+'. Confira a fila antes de tentar novamente.');}finally{if(button.isConnected)button.disabled=false;}
  };
 }
 async function finishCleanup(){
  // Serialize retries in this tab. The durable queue and RLS also protect
  // shared objects and prevent stale browser sessions from deleting replacements.
  if(cleanupRunning){await cleanupRunning.catch(()=>{});return finishCleanup();}
  cleanupRunning=(async()=>{
   const pending=await rpc('portal_admin_pending_file_cleanup');
   if(!Array.isArray(pending))throw Error('Fila de exclusão indisponível.');
   const errors=[];
   for(const bucket of ['materiais','lesson-planning']){
    const paths=pending.filter(x=>x.bucket===bucket&&x.ready).map(x=>x.path);
    for(let i=0;i<paths.length;i+=50){
     try{
      const result=bucket==='materiais'?await sb.storage.from('materiais').remove(paths.slice(i,i+50)):await sb.storage.from('lesson-planning').remove(paths.slice(i,i+50));
      if(result.error)errors.push(result.error);
     }catch(e){errors.push(e);}
    }
   }
   const remaining=await rpc('portal_admin_pending_file_cleanup');
   // Storage APIs can return success with zero removed rows under RLS.
   if(!Array.isArray(remaining))throw Error('Não foi possível confirmar a exclusão.');
   if(remaining.length)throw Error(remaining.length+' arquivo(s) aguardam exclusão física. Retome em Gerenciamento de armazenamento.');
   if(errors.length)console.warn('Storage retry reconciled:',errors);
  })();
  try{await cleanupRunning;}finally{cleanupRunning=null;}
 }
 async function flushDeletedFiles({silent=false}={}){
  try{await finishCleanup();window.PortalMaterialIntegrity?.invalidate();return true;}
  catch(e){console.warn('Limpeza de armazenamento pendente:',e);if(!silent)await portalAlert('Alteração salva no portal. A exclusão física ainda está pendente. Retome em Gerenciamento de armazenamento.');return false;}
 }
 async function history(){
  open('history');try{await Promise.all([load(),tgLoad()]);}catch(e){if(currentView==='history')root().innerHTML='<p role="alert">'+esc(errorText(e))+'</p>';return;}if(currentView!=='history')return;
  const people=students.filter(s=>!s.is_test_profile),year=Number(adminToday().date.slice(0,4));
  root().innerHTML='<div class="year-end-tools">'+header('Encerramento do ano letivo','Consolide a numeração e o progresso antes de retirar materiais antigos.')+'<section class="box"><h3>Histórico por aluno</h3><p>Revise os números e faça o backup local. O encerramento bloqueia novas alterações nas aulas do ano encerrado, conserva os registros para auditoria, as reposições pendentes, o vocabulário, os guias e as conquistas. Não exclui arquivos.</p><div class="ye-fields"><label>Aluno<select id="ye-student">'+people.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.full_name||s.email)+'</option>').join('')+'</select></label><label>Ano<input type="number" id="ye-year" min="2000" max="'+year+'" value="'+year+'"></label></div><div id="ye-history-result" aria-live="polite"></div></section><section class="box"><h3>Numeração da turma</h3><p class="small-note">Após encerrar o histórico de todos os integrantes, registre a última numeração coletiva para continuar a sequência.</p><label>Turma<select id="ye-group">'+(typeof tgGroups!=='undefined'?tgGroups:[]).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select></label><label>Última aula numerada da turma<input id="ye-group-last" type="number" min="0" max="10000"></label><label>Digite ENCERRAR<input id="ye-group-code" autocomplete="off"></label><button class="btn-ghost" id="ye-group-save">Consolidar numeração da turma</button><p id="ye-group-status" role="status"></p></section><section class="box"><h3>Limpeza opcional dos materiais</h3><p>Depois de consolidar o histórico, selecione os materiais vinculados exclusivamente a aulas consolidadas. Arquivos compartilhados com aulas abertas não entram neste filtro.</p><button class="btn-ghost" id="ye-archived">Ver materiais de aulas consolidadas</button></section></div>';
  id('ye-archived').onclick=()=>storage('archived');id('ye-student').onchange=historyPreview;id('ye-year').onchange=historyPreview;
  id('ye-group-save').onclick=async()=>{const last=id('ye-group-last').value,code=id('ye-group-code').value.trim(),group=id('ye-group').value,y=Number(id('ye-year').value);if(!group||!validNumber(last)||code!=='ENCERRAR'){notice('Preencha a turma, a última numeração e a confirmação.',id('ye-group-status'));return;}if(!await portalConfirm('Consolidar a numeração da turma até o final de '+y+'?'))return;const b=id('ye-group-save');b.disabled=true;try{await rpc('portal_admin_consolidate_group',{p_group:group,p_year:y,p_last:Number(last),p_code:code});await load();notice('Numeração coletiva consolidada. Próxima Class #'+(Number(last)+1),id('ye-group-status'));}catch(e){notice(errorText(e),id('ye-group-status'));}finally{b.disabled=false;}};
  await historyPreview();
 }
 async function historyPreview(){
  const holder=id('ye-history-result'),sid=id('ye-student')?.value,y=Number(id('ye-year')?.value);if(!holder||!sid)return;holder.textContent='Consultando histórico...';
  try{
   const p=await rpc('portal_admin_history_preview',{p_student:sid,p_year:y});if(!holder.isConnected||id('ye-student').value!==sid||Number(id('ye-year').value)!==y)return;
   const closed=p.latest_year!=null&&p.latest_year>=y;
   holder.innerHTML='<div class="ye-fields"><label>Última aula numerada<input id="ye-last" type="number" min="0" max="10000" value="'+Number(p.last_number)+'" '+(closed?'disabled':'')+'></label><label>Total acumulado de aulas realizadas<input id="ye-completed" type="number" min="'+Number(p.prior_completed)+'" max="10000" value="'+Number(p.completed)+'" '+(closed?'disabled':'')+'></label><div class="ye-kpi"><small>Próxima aula prevista</small><strong id="ye-next">Class #'+(Number(p.last_number)+1)+'</strong></div></div><div class="ye-grid">'+kpi('Tempo de aula acumulado',StudentJourney.duration(p.completed))+kpi('Palavras salvas no ano',p.stats.saved)+kpi('Conquistas preservadas',[10,30,50,100,150,200].filter(n=>n<=p.award_floor).length)+'</div>'+
   (closed?'<p>Histórico já consolidado até '+Number(p.latest_year)+'.</p>':'<p class="small-note">A numeração e o total de aulas realizadas podem ser diferentes. Ao encerrar '+y+', não será possível registrar ou editar aulas até 31/12/'+y+'. A retrospectiva fica preservada e só é publicada mediante sua autorização.</p><label class="ye-check"><input id="ye-review" type="checkbox"> Conferi os números e a retrospectiva.</label><label class="ye-check"><input id="ye-history-backup" type="checkbox"> Realizei e conferi o backup local.</label><label>Digite ENCERRAR<input id="ye-history-code" autocomplete="off"></label><button class="btn-dark-sm" id="ye-history-save">Consolidar histórico</button><p id="ye-status" role="status"></p>');
   if(closed)return;
   id('ye-last').oninput=e=>id('ye-next').textContent=validNumber(e.target.value)?'Class #'+(Number(e.target.value)+1):'—';
   id('ye-history-save').onclick=async()=>{const last=id('ye-last').value,n=id('ye-completed').value,backup=id('ye-history-backup').checked,review=id('ye-review').checked,code=id('ye-history-code').value.trim();if(!validNumber(last)||!validNumber(n)||Number(n)<p.prior_completed||!review||!backup||code!=='ENCERRAR'){notice('Revise os números, confirme as duas caixas e digite ENCERRAR.');return;}
    if(!await portalConfirm('Consolidar o histórico de '+y+' deste aluno? O período ficará fechado. Nenhum arquivo será excluído.'))return;
    const button=id('ye-history-save');button.disabled=true;try{await rpc('portal_admin_consolidate_history',{p_student:sid,p_year:y,p_last:Number(last),p_completed:Number(n),p_backup:backup,p_review:review,p_code:code});await load();await historyPreview();}catch(e){notice(errorText(e));}finally{button.disabled=false;}
   };
  }catch(e){if(holder.isConnected)holder.textContent=errorText(e);}
 }
 async function brand(){
  open('brand');await PortalBrand.refresh();if(currentView!=='brand')return;renderBrand();
 }
 function renderBrand(){
  const state=PortalBrand.state();root().innerHTML='<div class="year-end-tools">'+header('Identidade visual','Escolha quando migrar o portal do professor e de todos os alunos.')+'<div class="ye-grid">'+kpi('Identidade ativa',state.loaded?state.active:'Indisponível')+kpi('Visualização atual',state.preview||state.active)+kpi('Ambientes','Professor e aluno')+'</div><div class="ye-grid ye-brands"><section class="box"><h3>2026 · Identidade atual</h3><img src="logo.png" alt="Logo 2026"><p>Paleta atual em tons de azul.</p><button id="ye-preview-old" class="btn-ghost">Visualizar 2026</button></section><section class="box"><h3>2027 · Nova identidade</h3><img src="landing/logo-principal.svg" alt="Logo 2027"><p>Paleta e fontes já usadas na landing page.</p><button id="ye-preview-new" class="btn-ghost">Visualizar 2027</button></section></div>'+(state.preview?'<section class="box"><p>Prévia local: nenhum aluno foi afetado.</p><button id="ye-preview-exit" class="btn-ghost">Sair da prévia</button></section>':'')+'<section class="box"><h3>Migração global</h3><p>Altera a identidade visual de todos os ambientes do portal, inclusive o login. Não modifica dados nem a landing page. A mudança é aplicada ao abrir ou voltar à página.</p><div class="ye-actions"><button id="ye-brand-activate" class="btn-dark-sm" '+(!state.loaded?'disabled':'')+'>'+(state.active==='2027'?'Restaurar identidade visual 2026':'Ativar identidade visual 2027')+'</button><button id="ye-test-student" class="btn-ghost">Ver como aluno de teste</button></div><p id="ye-status" role="status"></p></section></div>';
  id('ye-preview-old').onclick=()=>{PortalBrand.setPreview('2026');renderBrand();};id('ye-preview-new').onclick=()=>{PortalBrand.setPreview('2027');renderBrand();};if(id('ye-preview-exit'))id('ye-preview-exit').onclick=()=>{PortalBrand.setPreview(null);renderBrand();};
  id('ye-test-student').onclick=()=>enterStudentTestMode();
  id('ye-brand-activate').onclick=async()=>{const next=state.active==='2027'?'2026':'2027';if(!await portalConfirm('Confirmar a alteração GLOBAL para a identidade '+next+'? Todos os alunos e o professor serão afetados.'))return;const button=id('ye-brand-activate');button.disabled=true;try{await PortalBrand.activate(next);renderBrand();notice('Identidade '+next+' ativada globalmente.');}catch(e){notice(errorText(e));button.disabled=false;}};
 }
 window.PortalYearEnd={load,flushDeletedFiles,checkpointFor,isClosed,closedContext,storage,history,brand,storageScopeMatches:scopeMatches,refreshBrandView(){if(currentView==='brand')renderBrand();},get ready(){return ready;}};
})();
