(function(){
'use strict';
const M=window.YearEndPreview, root=document.getElementById('demo-content'), status=document.getElementById('demo-status');
let state=M.initial(),view='storage',selected=new Set(),filters={owner:'',kind:'',orphan:false},studentId='s1';
const fmt=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1});
const mb=n=>fmt.format(n/1e6)+' MB',pct=n=>fmt.format(n)+'%';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function message(s){status.textContent=s;}
function kpi(label,value){return '<div class="demo-kpi"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';}
function title(h,p){return '<header class="crm-heading"><div><h1>'+esc(h)+'</h1><p>'+esc(p)+'</p></div></header>';}
function options(vals,current){return vals.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v||'Todos')+'</option>').join('');}
function applyTheme(){
 const brand=M.displayBrand(state),logo=document.getElementById('demo-logo');
 document.body.dataset.identity=brand;
 document.body.classList.toggle('admin-crm',view!=='student');
 document.getElementById('demo-teacher-nav').hidden=view==='student';
 document.getElementById('demo-student-nav').hidden=view!=='student';
 logo.src=brand==='2027'?'landing/logo-reversa.svg':'logo.png';logo.classList.toggle('demo-new-logo',brand==='2027');
 document.getElementById('demo-role').textContent=view==='student'?'Portal do aluno':'Painel do professor';
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
}
function navigate(next){view=next;message('');render();}
function storage(){
 const s=M.summaries(state),rows=M.filterFiles(state,filters),picked=state.files.filter(f=>selected.has(f.id));
 const present=state.files.reduce((acc,f)=>{acc[f.owner]=(acc[f.owner]||0)+f.bytes;return acc;},{});
 const cats=state.files.reduce((acc,f)=>{acc[f.kind]=(acc[f.kind]||0)+f.bytes;return acc;},{});
 return title('Gerenciamento de armazenamento','Acompanhe o consumo do Storage e administre os arquivos com segurança.')
  +'<div class="demo-kpis">'+kpi('Espaço utilizado',mb(s.total))+kpi('Espaço disponível',mb(s.free))+kpi('Arquivos armazenados',s.count)+'</div>'
  +'<section class="box"><div class="demo-between"><h3>Capacidade do plano gratuito</h3><span class="demo-pill">'+pct(s.pct)+' · '+M.warning(s.pct)+'</span></div><div class="demo-progress" data-warning="'+M.warning(s.pct)+'" role="progressbar" aria-label="Armazenamento utilizado" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+s.pct+'"><span style="width:'+Math.min(100,s.pct)+'%"></span></div><p class="demo-muted">'+mb(s.total)+' de 1 GB. Alertas configurados em 70%, 85% e 95%. A medição é uma simulação baseada no total consultado em 28/11.</p></section>'
  +'<div class="demo-split"><section class="box"><h3>Uso por categoria</h3><div class="demo-list">'+[{name:'Materiais de aula',bytes:s.materials},...M.protectedAssets.slice(1)].map(f=>'<div class="demo-between demo-line"><span>'+esc(f.name)+'</span><strong>'+mb(f.bytes)+'</strong></div>').join('')+'</div></section>'
  +'<section class="box"><h3>Uso por aluno, turma e formato</h3><p class="demo-muted">Distribuição apenas dos seis arquivos de teste; itens compartilhados contam uma única vez.</p><div class="demo-list">'+Object.entries(present).map(([n,b])=>'<div class="demo-between demo-line"><span>'+esc(n)+'</span><strong>'+mb(b)+'</strong></div>').join('')+'</div><div class="demo-list">'+Object.entries(cats).map(([n,b])=>'<div class="demo-between demo-line"><small>'+esc(n)+'</small><strong>'+mb(b)+'</strong></div>').join('')+'</div></section></div>'
  +'<section class="box"><div class="demo-between"><h3>Arquivos de materiais</h3><span class="demo-pill">Do maior para o menor</span></div><div class="demo-fields"><label>Aluno ou turma<select id="owner">'+options(['','Aluno de teste','Turma de teste','Sem vínculo'],filters.owner)+'</select></label><label>Tipo de material<select id="kind">'+options(['','Slides','Exercícios','Relatórios de desempenho','Sem vínculo'],filters.kind)+'</select></label><label>Vínculos<span class="demo-check"><input id="orphan" type="checkbox" '+(filters.orphan?'checked':'')+'> Somente arquivos sem vínculo</span></label></div>'
  +'<div class="demo-table"><table class="crm-table"><thead><tr><th><input id="all-files" type="checkbox" aria-label="Selecionar todos os arquivos filtrados" '+(rows.length&&rows.every(f=>selected.has(f.id))?'checked':'')+'></th><th>Arquivo</th><th>Aluno / turma</th><th>Tamanho</th><th>Vínculos</th></tr></thead><tbody>'+rows.map(f=>'<tr><td><input type="checkbox" data-file="'+f.id+'" aria-label="Selecionar '+esc(f.name)+'" '+(selected.has(f.id)?'checked':'')+'></td><td><strong>'+esc(f.name)+'</strong><small style="display:block;color:var(--text-soft)">'+esc(f.kind)+' · '+f.year+'</small></td><td>'+esc(f.owner)+'</td><td>'+mb(f.bytes)+'</td><td>'+f.links+(f.links>1?' · compartilhado':'')+'</td></tr>').join('')+(rows.length?'':'<tr><td colspan="5">Nenhum arquivo encontrado.</td></tr>')+'</tbody></table></div>'
  +'<div class="demo-actions"><span id="selection-summary">'+picked.length+' selecionado(s) · '+mb(picked.reduce((b,f)=>b+f.bytes,0))+'</span><button id="delete-files" class="btn-ghost demo-danger" '+(picked.length?'':'disabled')+'>Excluir selecionados (simular)</button><button id="clear-selection" class="btn-ghost">Limpar seleção</button></div><p class="demo-muted">A exclusão de um arquivo compartilhado afeta seus vínculos. Fotos, materiais do visitante e assinatura não fazem parte desta limpeza. A operação abaixo é apenas uma simulação.</p></section>';
}
function history(){
 const s=state.students.find(x=>x.id===studentId),archived=s.archived;
 return title('Encerramento do ano letivo','Consolide o progresso acadêmico antes de remover os materiais anteriores.')
 +'<section class="box"><div class="demo-between"><h3>Ano letivo 2026</h3><span class="demo-pill">'+state.students.filter(x=>x.archived).length+' de '+state.students.length+' históricos consolidados</span></div><ol class="demo-step-list"><li>Confira a última aula numerada e as aulas realizadas.</li><li>Preserve as conquistas e a retrospectiva.</li><li>Confirme o backup local dos materiais.</li><li>Consolide os dados e, se desejar, simule a remoção dos materiais individuais de 2026.</li></ol></section>'
 +'<section class="box"><h3>Histórico acadêmico por aluno</h3><label>Aluno<select id="history-student">'+state.students.map(x=>'<option value="'+x.id+'" '+(x.id===studentId?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label><p class="demo-muted">'+(archived?'Histórico consolidado. Aulas novas continuam a partir do último número.':'Defina os números manualmente, caso as datas sejam imprecisas. A numeração e as aulas efetivamente realizadas são indicadores diferentes.')+'</p>'
 +'<div class="demo-fields"><label>Última aula numerada<input id="history-last" type="number" min="0" max="10000" step="1" value="'+s.last+'" '+(archived?'disabled':'')+'></label><label>Aulas realizadas<input id="history-completed" type="number" min="0" max="10000" step="1" value="'+s.completed+'" '+(archived?'disabled':'')+'></label><div class="demo-kpi"><small>Próxima aula prevista</small><strong id="next-label">Class #'+(s.last+1)+'</strong></div></div><div class="demo-kpis">'+kpi('Tempo total em aula',M.duration(s.completed))+kpi('Palavras salvas',s.words)+kpi('Marcos alcançados',s.earned.length)+'</div>'
 +'<div class="demo-badge-row">'+s.earned.map(n=>'<img src="badges/badge-'+n+'.png" alt="Conquista de '+n+' aulas">').join('')+(s.earned.length?'':'<span class="demo-muted">Nenhuma conquista ainda.</span>')+'</div><p class="demo-muted">Preservados: '+s.owed+' reposição(ões) pendente(s), vocabulário, conquistas e dados de estudo'+(s.unlocked?' · '+s.guides+' Grammar Guides estudados.':'.')+'</p>'
 +(archived?'<div class="demo-banner"><strong>Histórico consolidado.</strong> Retrospectiva de 2026 preservada; '+s.newClasses+' nova(s) aula(s) após o encerramento. Os materiais compartilhados não são apagados por esta operação individual.</div><button id="add-class" class="btn-dark-sm">Simular cadastro da Class #'+(s.last+1)+'</button>':
 '<div class="demo-check"><input id="review-confirm" type="checkbox"><label for="review-confirm">Conferi os números e a retrospectiva anual.</label></div><div class="demo-check"><input id="backup-confirm" type="checkbox"><label for="backup-confirm">Realizei e conferi o backup local.</label></div><div class="demo-check"><input id="remove-old" type="checkbox" '+(s.id==='s1'?'':'disabled')+'><label for="remove-old">Remover materiais individuais de 2026 (opcional, simulado).</label></div><label>Para confirmar, digite ENCERRAR<input id="history-code" autocomplete="off" placeholder="ENCERRAR"></label><div id="history-error" class="demo-form-error" role="alert"></div><div class="demo-actions"><button id="consolidate" class="btn-dark-sm">Consolidar histórico (simular)</button></div>')
 +'</section>';
}
function brand(){
 return title('Identidade visual','Controle a transição do portal do professor e de todos os alunos.')
 +'<div class="demo-kpis">'+kpi('Identidade ativa',state.brand)+kpi('Visualização atual',M.displayBrand(state))+kpi('Ambientes','Professor e aluno')+'</div>'
 +'<div class="demo-split"><section class="box"><h3>2026 · Identidade atual</h3><img src="logo.png" width="76" height="76" style="object-fit:contain" alt="Logo atual"><div class="demo-palette">'+['#16213E','#5B93C4','#E4EFF9','#C98A2E'].map(c=>'<span class="demo-swatch" style="background:'+c+'" title="'+c+'"></span>').join('')+'</div><p class="demo-muted">Paleta azul, tipografia e layout do portal atual.</p><button id="preview-old" class="btn-ghost">Visualizar 2026</button></section><section class="box"><h3>2027 · Nova identidade</h3><img class="demo-signature-logo" src="landing/logo-principal.svg" alt="Nova logo DC English Classes"><div class="demo-palette">'+['#1E3D2F','#6B7A3E','#B5583B','#C2B59B','#6E1E2F'].map(c=>'<span class="demo-swatch" style="background:'+c+'" title="'+c+'"></span>').join('')+'</div><p class="demo-muted">Prévia do novo visual usando a marca, paleta e fontes da landing page.</p><button id="preview-new" class="btn-ghost">Visualizar identidade 2027</button></section></div>'
 +(state.previewBrand?'<div class="demo-banner"><strong>Visualização temporária.</strong> A identidade ativa continua '+state.brand+'. <button id="exit-preview" class="btn-ghost">Sair da prévia</button></div>':'')
 +'<section class="box"><h3>Migração global</h3><p class="demo-muted">Na versão definitiva, a configuração será centralizada e aplicada aos dois ambientes. A simulação não altera nenhum portal real.</p><div class="demo-actions"><button id="activate-brand" class="btn-dark-sm">'+(state.brand==='2026'?'Ativar identidade visual 2027':'Restaurar identidade visual 2026')+'</button><button id="view-student" class="btn-ghost">Ver como aluno</button></div></section>';
}
function studentHome(){
 const s=state.students.find(x=>x.id===studentId),stats={completed:s.completed,saved:s.words,guides:s.guides,badges:s.earned.length,grammarUnlocked:s.unlocked};
 return '<div class="home-dashboard demo-student-home"><header class="dashboard-heading"><span class="dashboard-kicker">PORTAL DO ALUNO · DEMONSTRAÇÃO</span><div class="welcome-row"><div class="welcome-avatar" style="background:var(--sky-soft)" aria-hidden="true"></div><div><h1>Olá, aluno!</h1><p class="dashboard-lead">Acompanhe sua evolução e continue aprendendo.</p></div></div></header><div id="demo-retro"></div>'+StudentJourney.render(stats,'pt')+'<section class="box"><h3>Conquistas</h3><div class="demo-badge-row">'+s.earned.map(n=>'<img src="badges/badge-'+n+'.png" alt="Conquista de '+n+' aulas">').join('')+'</div><p class="demo-muted">Próxima aula: Class #'+(s.last+1)+'</p></section><section class="dashboard-hero"><div class="dashboard-hero-copy"><span class="dashboard-hero-kicker">CONTINUE APRENDENDO</span><h2>Suas aulas, em um só lugar.</h2><p>Revise slides, exercícios e relatórios no seu ritmo.</p></div><button class="dashboard-hero-action" id="back-history">Voltar ao modo professor</button></section></div>';
}
function overview(){return title('Visão geral','Prévia das ferramentas administrativas')+'<div class="demo-kpis">'+kpi('Alunos de teste',state.students.length)+kpi('Armazenamento',mb(M.summaries(state).total))+kpi('Identidade ativa',state.brand)+'</div><section class="box"><h3>Ferramentas</h3><div class="demo-actions"><button id="to-storage" class="btn-dark-sm">Gerenciamento de armazenamento</button><button id="to-history" class="btn-ghost">Encerramento do ano letivo</button><button id="to-brand" class="btn-ghost">Identidade visual</button></div></section>';}
function on(id,event,fn){document.getElementById(id)?.addEventListener(event,fn);}
function render(){
 applyTheme();root.innerHTML=({storage,history,brand,student:studentHome,overview}[view]||storage)();
 if(view==='storage'){
  on('owner','change',e=>{filters.owner=e.target.value;render();});on('kind','change',e=>{filters.kind=e.target.value;render();});on('orphan','change',e=>{filters.orphan=e.target.checked;render();});
  root.querySelectorAll('[data-file]').forEach(x=>x.addEventListener('change',()=>{if(x.checked)selected.add(x.dataset.file);else selected.delete(x.dataset.file);render();}));
  on('all-files','change',e=>{M.filterFiles(state,filters).forEach(f=>e.target.checked?selected.add(f.id):selected.delete(f.id));render();});
  on('clear-selection','click',()=>{selected.clear();render();});
  on('delete-files','click',async()=>{let ids=[...selected];if(!ids.length)return;if(await portalConfirm('Simular a exclusão de '+ids.length+' arquivo(s), incluindo seus vínculos? Nenhum arquivo real será removido.')){state=M.removeSelection(state,ids,true);selected.clear();render();message('Exclusão simulada. Os totais foram recalculados.');}});
 }
 if(view==='history'){
  on('history-student','change',e=>{studentId=e.target.value;render();});
  on('history-last','input',e=>{document.getElementById('next-label').textContent=e.target.value===''?'—':'Class #'+(Number(e.target.value)+1);});
  on('consolidate','click',()=>{const read=id=>document.getElementById(id),last=read('history-last').value,completed=read('history-completed').value;try{if(last===''||completed==='')throw Error('Preencha os dois campos numéricos.');state=M.consolidate(state,studentId,{last:Number(last),completed:Number(completed),backup:read('backup-confirm').checked,review:read('review-confirm').checked,code:read('history-code').value.trim(),removeMaterials:read('remove-old').checked});selected.clear();render();message('Histórico consolidado na simulação. O aluno mantém seu progresso.');}catch(e){read('history-error').textContent=e.message;}});
  on('add-class','click',()=>{state=M.addClass(state,studentId);render();message('Nova aula simulada; os indicadores foram atualizados.');});
 }
 if(view==='brand'){
  on('preview-old','click',()=>{state=M.previewBrand(state,'2026');render();});
  on('preview-new','click',()=>{state=M.previewBrand(state,'2027');render();});
  on('exit-preview','click',()=>{state=M.previewBrand(state,null);render();});
  on('activate-brand','click',async()=>{const next=state.brand==='2026'?'2027':'2026';if(await portalConfirm('Confirmar '+(next==='2027'?'a migração para 2027':'a restauração da identidade 2026')+'? A mudança será visível no professor e no aluno de teste. Esta simulação não altera o sistema real.')){state=M.chooseBrand(state,next,true);render();message('Identidade '+next+' ativada na simulação.');}});
  on('view-student','click',()=>navigate('student'));
 }
 if(view==='student'){
  const s=state.students.find(x=>x.id===studentId);
  StudentJourney.mountRetrospective(document.getElementById('demo-retro'),s.yearReview?{year:2026,stats:s.yearReview}:null,'pt');
  on('back-history','click',()=>navigate('history'));
 }
 if(view==='overview'){on('to-storage','click',()=>navigate('storage'));on('to-history','click',()=>navigate('history'));on('to-brand','click',()=>navigate('brand'));}
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
const toggle=()=>document.body.classList.toggle('dark-mode');on('demo-theme','click',toggle);on('mobile-theme','click',toggle);
on('demo-reset','click',()=>{state=M.initial();filters={owner:'',kind:'',orphan:false};selected.clear();studentId='s1';navigate('storage');});
render();
})();
