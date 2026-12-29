const ICONS = {
  ppt: ['ic-ppt','P'],
  pdf: ['ic-pdf','PDF'],
  ex:  ['ic-ex','Ex'],
  rep: ['ic-rep','R'],
};
const TYPE_LABELS = Object.fromEntries(['ppt','pdf','ex','rep'].map(type => [type, materialTypeLabel(type, 'pt')]));
const WEEKDAY_LABELS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

let students = [];
let teacherTestProfile = null;
let currentStudent = null;
let currentLessons = [];
let currentLessonsReady = false;
let currentTab = 'calendario';
let currentView = 'home'; // 'home' | 'comunicados' | 'student'
let danielPendingTotal = 0;
let textPendingTotal = 0;
let pendingCountsByStudent = {};
let crmInbox = {};
let crmInboxError = false;
// Arquivos selecionados em diferentes pastas antes de cadastrar a aula.
let quickLessonFiles = [];

(async function init(){
  const session = await requireSession();
  if (!session) return;

  const profile = await getMyProfile(session.user.id);
  if (!profile) { await signOutAndRedirect(); return; }

  if (profile.role !== 'admin') {
    window.location.href = 'aluno.html';
    return;
  }

  teacherTestProfile = makeTeacherTestProfile(profile);
  await syncThemeFromProfile(profile);
  document.getElementById('theme-toggle-container').innerHTML = buildThemeToggle(profile.id);

  await Promise.all([PortalYearEnd.load(),loadStudents(),refreshPendingCounts(),ccLoadCloud().catch(error=>{console.error(error);portalAlert('Não foi possível carregar o calendário do Supabase. As alterações do calendário estão bloqueadas até recarregar a página.');})]);
  void PortalYearEnd.flushDeletedFiles?.({silent:true});
  renderNav();
  const requestedStudent = new URLSearchParams(location.search).get('student');
  if (requestedStudent && students.some(s => s.id === requestedStudent)) await openStudent(requestedStudent);
  else renderHome();
  window.addEventListener('focus',crmRefreshIndicators);
  setInterval(()=>{if(!document.hidden)crmRefreshIndicators();},60000);
})();

async function loadStudents(){
  const { data, error } = await sb
    .from('profiles')
    .select('*')
    .eq('role', 'student')
    .order('created_at', { ascending: true });

  if (error) console.error(error);
  students = data || [];
  if (teacherTestProfile) students.push(teacherTestProfile);
  sortStudentsBySchedule();
}

function sortStudentsBySchedule(){
  students.sort((a, b) => {
    if (a.is_test_profile) return b.is_test_profile ? 0 : 1;
    if (b.is_test_profile) return -1;
    const aHas = a.lesson_weekday != null && a.lesson_time;
    const bHas = b.lesson_weekday != null && b.lesson_time;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (!aHas && !bHas) return 0; // mantém a ordem de cadastro entre quem não tem horário definido
    if (a.lesson_weekday !== b.lesson_weekday) return a.lesson_weekday - b.lesson_weekday;
    return a.lesson_time.localeCompare(b.lesson_time);
  });
}

async function refreshPendingCounts(){
  const queries=await Promise.all([
    sb.from('daniel_questions').select('id,student_id').is('answer',null),
    sb.from('material_requests').select('id,student_id').eq('status','pending'),
    sb.from('text_submissions').select('id,student_id').eq('status','pending'),
    sb.from('lesson_topic_suggestions').select('id,student_id').eq('status','pending')
  ]);
  crmInboxError=queries.some(q=>q.error);
  const next={},counts={};
  const kinds=['questions','materials','texts','materials'];
  queries.forEach((q,i)=>{if(q.error)return;(q.data||[]).forEach(r=>{const entry=next[r.student_id]??=( {questions:[],materials:[],texts:[]} );entry[kinds[i]].push(r.id);if(i<2||i===3)counts[r.student_id]=(counts[r.student_id]||0)+1;});});
  crmInbox=next;
  pendingCountsByStudent=counts;
  if(!queries[2].error)textPendingTotal=(queries[2].data||[]).length;
  danielPendingTotal=(queries[0].data||[]).filter(q=>!teacherTestProfile||q.student_id!==teacherTestProfile.id).length;
}
function crmInboxFor(id){return crmInbox[id]||{questions:[],materials:[],texts:[]}}
function crmInboxCount(id){const e=crmInboxFor(id);return e.questions.length+e.materials.length+e.texts.length}
function crmCountBadge(n,label){return n?'<span class="crm-inbox-count" aria-label="'+escapeHtml(label)+': '+n+'">'+n+'</span>':''}
async function crmRefreshIndicators(){
  await refreshPendingCounts();
  document.querySelectorAll('[data-crm-inbox]').forEach(el=>{const e=crmInboxFor(el.dataset.crmInbox),k=el.dataset.crmKind;const n=k?e[k].length:crmInboxCount(el.dataset.crmInbox);el.innerHTML=crmCountBadge(n,'Pendências');});
  const nav=document.querySelector('[data-crm-nav-inbox]');
  if(nav)nav.innerHTML=crmCountBadge(students.filter(s=>!s.is_test_profile).reduce((a,s)=>a+crmInboxCount(s.id),0),'Envios e dúvidas');
  setAdminTextPendingTotal(textPendingTotal);
}
function setAdminTextPendingTotal(count){
 textPendingTotal=Math.max(0,Number(count)||0);
 const badge=document.querySelector('[data-crm-nav-texts]');
 if(badge)badge.innerHTML=crmCountBadge(textPendingTotal,'Textos aguardando correção');
}
function renderNav(){
 const groups=[
  ['GESTÃO',[
   ['home','Visão Geral','dashboard','renderHome()'],
   ['alunos','Alunos','users','ccRoster()'],
   ['turmas','Turmas','users','tgOpen()'],
   ['agenda','Agenda','calendar','ccGlobalView()'],
   ['comunicados','Comunicados','megaphone','openComunicados()']
  ]],
  ['PEDAGÓGICO',[
   ['guias','Guias de Gramática','book','openGuias()'],
   ['daniel','Pergunte ao Daniel','message','openDanielModule()'],
   ['textos','Textos para Correção','file','openTextosModule()'],
   ['materiais-busca','Banco de Aulas e Materiais','file','crmMaterialSearch()']
  ]],
  ['FERRAMENTAS',[
   ['test','Modo de Aluno de Teste','graduation','enterStudentTestMode()'],
   ['testprofile','Editar aluno teste','users','openStudent(teacherTestProfile.id)'],
   ['storage','Gerenciamento de Armazenamento','file','PortalYearEnd.storage()'],
   ['atividades','Atividades Recentes','activity','openRecentAdminActivity()'],
   ['history','Encerramento do Ano Letivo','calendar','PortalYearEnd.history()'],
   ['diagnostics','Diagnóstico Técnico','activity','crmDiagnostics()'],
   ['brand','Identidade Visual','settings','PortalYearEnd.brand()'],
   ['student-registration','Adicionar aluno','plus','openStudentRegistration()']
  ]],
  ['LANDING PAGE',[
   ['landing','Site','external','https://dc-englishclasses.vercel.app/'],
   ['leads','Administração','settings','https://dc-englishclasses.vercel.app/admin.html']
  ]]
 ];
 const configKeys=new Set(['storage','history','diagnostics','brand']);
 const renderItem=([key,name,icon,action])=>{
  const isTest=currentView==='student'&&currentStudent?.is_test_profile;
  const active=currentView===key||(key==='alunos'&&currentView==='student'&&!isTest)||(key==='testprofile'&&isTest);
  const inner=crmIcon(icon)+'<span class="nav-item-label">'+name+'</span>'+(key==='daniel'&&danielPendingTotal?'<span class="pill">'+danielPendingTotal+'</span>':'')+(key==='alunos'?'<span data-crm-nav-inbox>'+crmCountBadge(students.filter(s=>!s.is_test_profile).reduce((a,s)=>a+crmInboxCount(s.id),0),'Envios e dúvidas')+'</span>':'')+(key==='textos'?'<span data-crm-nav-texts>'+crmCountBadge(textPendingTotal,'Textos aguardando correção')+'</span>':'');
  // Itens externos são links reais (button + window.open via innerHTML pode ser
  // bloqueado como popup e não permite abrir com botão direito/toque longo).
  if(/^https:\/\//.test(action))return '<a class="nav-item crm-nav" href="'+escapeHtml(action)+'" target="_blank" rel="noopener">'+inner+'</a>';
  return '<button type="button" class="nav-item crm-nav'+(active?' active':'')+'" onclick="'+escapeHtml(action)+'"'+(active?' aria-current="page"':'')+'>'+inner+'</button>';
 };
 const nav=document.getElementById('nav-container');
 const wasOpen=nav.querySelector?.('.dc-imp-config')?.open;
 nav.innerHTML=groups.map(([label,items])=>{
  const normal=items.filter(([key])=>!configKeys.has(key)&&key!=='student-registration');
  const config=items.filter(([key])=>configKeys.has(key));
  return '<div class="nav-label">'+label+'</div>'+normal.map(renderItem).join('')+(config.length?'<details class="dc-imp-config" '+(wasOpen||config.some(([key])=>key===currentView)?'open':'')+'><summary>Configurações</summary>'+config.map(renderItem).join('')+'</details>':'');
 }).join('');
}
function filterAdminStudentNav(query){
  const value = (query || '').trim().toLocaleLowerCase('pt-BR');
  document.querySelectorAll('.admin-student-nav').forEach(item => {
    item.hidden = !item.dataset.searchName.includes(value);
  });
}

// São Paulo timezone: today and weekly schedule reflect the school's local calendar.
function adminToday(){
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const day = { Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6, Sun:7 }[values.weekday];
  return { day, date: `${values.year}-${values.month}-${values.day}` };
}

function studentDashboardLabel(student){
  return escapeHtml(student.full_name || student.email || 'Aluno sem nome');
}

let crmRegisteredDates=new Set();
async function loadReportPendencies(){
  const pending=[], registered=new Set(), nativeReports=new Set();
  // Older installations can still use PDF reports before the additive migration.
  for(let offset=0;;offset+=500){
    const {data,error}=await sb.from('performance_reports').select('lesson_id').order('lesson_id').range(offset,offset+499);
    if(error){console.warn('Native report pendencies unavailable',error);break;}
    for(const r of data||[])nativeReports.add(r.lesson_id);
    if((data||[]).length<500)break;
  }
  const awaitingValidation=new Set();
  for(let offset=0;;offset+=500){
    const {data,error}=await sb.from('performance_report_drafts').select('lesson_id,content').order('lesson_id').range(offset,offset+499);
    if(error){console.warn('Draft pendencies unavailable',error);break;}
    for(const r of data||[])if(r.content?._meta?.awaiting_validation)awaitingValidation.add(r.lesson_id);
    if((data||[]).length<500)break;
  }
  const studentById=new Map(students.filter(s=>!s.is_test_profile).map(s=>[s.id,s]));
  for(let offset=0;;offset+=500){
    const {data,error}=await sb.from('lessons').select('id,student_id,group_id,lesson_date,title,calendar_status,report_pending_dismissed,resources(type)').order('id',{ascending:true}).range(offset,offset+499);
    if(error)throw error;
    const batch=data||[];
    for(const lesson of batch){
      const student=studentById.get(lesson.student_id);
      if(!student)continue;
      if(lesson.lesson_date&&(!lesson.calendar_status||lesson.calendar_status==='done'))registered.add(lesson.student_id+'|'+lesson.lesson_date);
      const awaiting=awaitingValidation.has(lesson.id);
      if(nativeReports.has(lesson.id))continue;
      // Rascunho aguardando validação é trabalho do professor: gera pendência
      // mesmo se a aula foi dispensada/arquivada ou tem outro status.
      if(!awaiting){
        // Apenas aulas realizadas geram pendência comum de relatório.
        if(lesson.calendar_status&&lesson.calendar_status!=='done')continue;
        if(lesson.report_pending_dismissed||(lesson.resources||[]).some(r=>r.type==='rep'))continue;
      }
      pending.push({lesson,studentName:student.full_name||student.email||'Aluno',missingLesson:false,awaitingValidation:awaiting});
    }
    if(batch.length<500)break;
  }
  for(const student of studentById.values()){
    for(const date of ccManualDoneDates(ccData(student))){
      if(PortalYearEnd.isClosed(student.id,date)||registered.has(student.id+'|'+date)||crmDismissed(student.id,'missing:'+date))continue;
      pending.push({lesson:{student_id:student.id,lesson_date:date,title:'Aula realizada',group_id:ccData(student).events[date]?.group_id||null},studentName:student.full_name||student.email||'Aluno',missingLesson:true});
    }
  }
  crmRegisteredDates=registered;
  return pending.sort((a,b)=>(b.lesson.lesson_date||'').localeCompare(a.lesson.lesson_date||'')||a.studentName.localeCompare(b.studentName,'pt-BR'));
}
async function openMissingLesson(studentId,date){
  await openStudent(studentId);
  await ccOpenDate(studentId,date);
}

// Abre a videochamada da aula diretamente, sem navegar para o perfil.
function openTodayClassCall(studentId){
  const student = students.find(item => item.id === studentId);
  if (!student) {
    portalAlert('Aluno não encontrado.');
    return;
  }
  const url = (student.permanent_lesson_link || '').trim();
  if (!url) {
    portalAlert('Este aluno ainda não possui um link fixo de videochamada cadastrado.');
    return;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Unsupported protocol');
    window.open(parsed.href, '_blank', 'noopener,noreferrer');
  } catch(error) {
    portalAlert('O link de videochamada cadastrado para este aluno é inválido.');
  }
}

let crmHomeRequest=0;
async function renderHome(){
  currentStudent = null;
  currentView = 'home';
  renderNav();
  const today = adminToday();
  const homeRequest = ++crmHomeRequest;
  let completedIds = new Set(), registeredIds = new Set(), registeredLessons=[], agendaLoadError = false, groupLoadError=false;
  const groupsReady=tgLoad();
  const lessonsReady=Promise.resolve(sb.from('lessons').select('student_id,calendar_status,group_id,lesson_date').eq('lesson_date',today.date)).then(result=>({result}),error=>({error}));
  // Resolve the group source before building or counting the daily agenda.
  try{await groupsReady;}catch(error){console.error('Agenda: falha ao consultar turmas',error);groupLoadError=true;}
  try { const loaded=await lessonsReady;if(loaded.error)throw loaded.error;const {data,error}=loaded.result; if(error)throw error; registeredLessons=data||[]; registeredIds=new Set((data||[]).map(l=>l.student_id)); completedIds=new Set((data||[]).filter(l=>!l.calendar_status||l.calendar_status==='done').map(l=>l.student_id)); } catch(error){console.error('Agenda: falha ao consultar aulas cadastradas',error);agendaLoadError=true;}
  if(currentView!=='home'||homeRequest!==crmHomeRequest)return;
  const classes = groupLoadError?[]:crmGroupDailyAgenda(ccAgenda(today,completedIds,true,registeredIds,registeredLessons));
  const main = document.getElementById('main-content');
  main.innerHTML = `

    <header class="crm-heading"><div><h1>Visão geral</h1><p>Painel de gestão acadêmica</p></div><div class="crm-heading-tools"><button class="crm-icon-btn" aria-label="Ver pendências" onclick="document.getElementById('crm-pendencias').scrollIntoView({behavior:'smooth'})">${crmIcon('bell')}</button><span class="crm-avatar crm-avatar-small">DC</span></div></header>
    <section class="crm-kpis">
     ${crmKpi('Alunos ativos',students.filter(s=>!s.is_test_profile).length,'users')}
     ${crmKpi('Aulas hoje',groupLoadError?'—':classes.length,'calendar')}
     ${crmKpi('Reposições pendentes',students.filter(s=>!s.is_test_profile).reduce((a,s)=>a+ccPending(ccData(s)),0),'refresh','crm-replacement-stat')}
     ${crmKpi('Pendências de aulas e relatórios','—','file','report-pending-stat')}
    </section>
    <section class="crm-panel" id="crm-material-integrity" hidden aria-live="polite"></section>
    <div class="crm-home-layout">
      <div class="crm-home-column">
    <section class="crm-panel crm-today-panel"><div class="crm-panel-head"><h3>Agenda de hoje</h3><button class="crm-link" onclick="ccGlobalView()">Ver agenda completa →</button></div>
    <div class="crm-table-wrap"><table class="crm-table"><thead><tr><th>Horário</th><th>Aluno</th><th>Tipo</th><th>Status</th><th>Ações</th></tr></thead><tbody>${crmTodayRowsHtml(classes)||(groupLoadError?'<tr><td colspan="5" class="crm-empty">Agenda indisponível.</td></tr>':'<tr><td colspan="5" class="crm-empty">Nenhuma aula prevista para hoje.</td></tr>')}</tbody></table></div><p id="crm-agenda-feedback" class="crm-muted crm-agenda-feedback" role="status">${groupLoadError?'Não foi possível carregar as turmas. Reabra a Home para tentar novamente.':agendaLoadError?'Não foi possível consultar as aulas cadastradas. O status será verificado antes de salvar.':'Altere o status diretamente na tabela. Para ajustar a frequência individual de uma turma, abra o calendário.'}</p></section>
      <section class="crm-panel crm-month-panel" id="crm-month-calendar" aria-label="Calendário mensal"></section>
      </div>
      <div class="crm-home-column">
      <section class="crm-panel" id="crm-pendencias"><div class="crm-panel-head"><h3>Central de pendências</h3><span class="crm-muted" id="report-pending-count">—</span></div><div id="crm-other-pending">${crmOtherPending()}</div><div id="report-pending-list" aria-live="polite"><p class="crm-empty">Verificando relatórios...</p></div><div id="tg-home-pending">${tgPendingHtml()}</div></section>
      <section class="crm-panel crm-plan-panel" id="crm-weekly-planning" aria-label="Planejamento semanal"></section>
      </div>
    </div>
  `;
  void window.PortalMaterialIntegrity?.home(document.getElementById('crm-material-integrity'));
  crmMountMonthlyCalendar(document.getElementById('crm-month-calendar'),groupsReady);
  crmMountWeeklyPlanning(document.getElementById('crm-weekly-planning'),groupsReady);
  try {
    await groupsReady;
    const pendencies = await loadReportPendencies();
    // Evita sobrescrever outra tela se o usuário navegar durante o carregamento.
    if (currentView !== 'home' || homeRequest!==crmHomeRequest || !document.getElementById('report-pending-list')) return;
    document.getElementById('report-pending-count').textContent = String(pendencies.length);
    document.getElementById('report-pending-stat').textContent = String(pendencies.length);
    document.getElementById('report-pending-list').innerHTML = crmGroupedLessons(pendencies);
    document.getElementById('crm-other-pending').innerHTML=crmOtherPending();
    document.getElementById('crm-replacement-stat').textContent=String(students.filter(s=>!s.is_test_profile).reduce((n,s)=>{const x=ccData(s);return n+Object.entries(x.events).filter(([date,e])=>!e.group_id&&ccReplacementDebt(x,date)&&!crmRegisteredDates.has(s.id+'|'+date)&&!ccReplacementSettled(x,date,rd=>crmRegisteredDates.has(s.id+'|'+rd))).length;},0)+tgGroupReplacementRows().length);
  } catch(error) {
    console.error('Falha ao consultar pendências de relatórios:', error);
    if (currentView !== 'home') return;
    const count = document.getElementById('report-pending-count');
    const list = document.getElementById('report-pending-list');
    if (count) count.textContent = '—';
    const stat = document.getElementById('report-pending-stat');
    if (stat) stat.textContent = '—';
    if (list) list.innerHTML = '<div class="small-note">Não foi possível carregar as pendências. Abra a Home novamente para tentar.</div>';
  }
}


function openRecentAdminActivity(){
  currentStudent = null;
  currentView = 'atividades';
  renderNav();
  document.getElementById('main-content').innerHTML = crmActivityPageHtml('openRecentAdminActivity()');
  return renderRecentAdminActivity();
}

async function renderRecentAdminActivity(){
  const target = document.getElementById('admin-recent-activity-list');
  if (!target) return;
  try {
    let query = sb.from('activity_log')
      .select('student_id, action, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (teacherTestProfile) query = query.neq('student_id', teacherTestProfile.id);
    const { data, error } = await query;
    if (error) throw error;
    if (currentView !== 'atividades' || !target.isConnected) return;
    target.innerHTML = crmActivityRows(data || [], students);
  } catch (error) {
    console.error('Erro ao carregar atividades recentes:', error);
    if (target.isConnected) target.innerHTML = '<p class="dashboard-muted">Não foi possível carregar as atividades. Clique em Atualizar para tentar novamente.</p>';
  }
}

async function dismissReportPending(lessonId){
  if (!await portalConfirm('Descartar esta pendência? A aula e os materiais serão mantidos. Esta pendência não aparecerá novamente na Home.')) return;
  const { error } = await sb.from('lessons')
    .update({ report_pending_dismissed: true })
    .eq('id', lessonId);
  if (error) {
    console.error('Não foi possível descartar a pendência:', error);
    portalAlert('Não foi possível descartar a pendência. Tente novamente.');
    return;
  }
  if (currentView === 'home') await renderHome();
}

async function openPendingReport(studentId, lessonId){
  await openStudent(studentId);
  openAddMaterialToLesson(lessonId);
}

let guiasCurrentLevel = 'basico';
const guiasBatchDrafts=new Map();
let guiasVisibleMaterials=[];
function guiasDraft(level=guiasCurrentLevel){if(!guiasBatchDrafts.has(level))guiasBatchDrafts.set(level,GrammarBatch.newDraft(level));return guiasBatchDrafts.get(level);}
const GUIAS_LEVEL_LABELS = { basico: 'Básico (A1/A2)', intermediario: 'Intermediário (B1/B2)', avancado: 'Avançado (C1+)' };
const GUIAS_SUBLEVELS = { basico: ['A1','A2'], intermediario: ['B1','B2'], avancado: ['C1'] };

async function openGuias(){
  currentStudent = null;
  currentView = 'guias';
  renderNav();
  await renderGuiasView();
}

async function renderGuiasView(){
  const { data: settingData } = await sb.from('app_settings').select('value').eq('key', 'grammar_guides_locked').single();
  if(currentView!=='guias')return;
  const isLocked = !settingData || settingData.value !== 'false';

  document.getElementById('main-content').innerHTML = `
    <div class="topline">
      <div>
        <h1>Guias de Gramática</h1>
        <div class="sub">Materiais organizados por nível (Básico, Intermediário, Avançado)</div>
      </div>
    </div>

    <div class="box" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div>
        <h3 style="margin:0 0 4px;">Status para os alunos</h3>
        <div class="small-note" style="margin-top:0;">
          ${isLocked
            ? 'O conteúdo está BLOQUEADO — os alunos não veem esta seção em lugar nenhum do portal.'
            : 'O conteúdo está DESBLOQUEADO — todos os alunos já podem acessar os Guias de Gramática.'}
        </div>
      </div>
      <div style="flex:0 0 auto;">
        <button class="btn-dark-sm" onclick="setGuiasLock(true)" ${isLocked ? 'disabled' : ''}>Bloquear conteúdo</button>
        <button class="btn-ghost" onclick="setGuiasLock(false)" ${!isLocked ? 'disabled' : ''}>Desbloquear conteúdo</button>
      </div>
    </div>

    <div class="role-switch" style="max-width:460px;margin-bottom:20px;">
      <button class="${guiasCurrentLevel === 'basico' ? 'active' : ''}" onclick="switchGuiasLevel('basico')">Básico (A1/A2)</button>
      <button class="${guiasCurrentLevel === 'intermediario' ? 'active' : ''}" onclick="switchGuiasLevel('intermediario')">Intermediário (B1/B2)</button>
      <button class="${guiasCurrentLevel === 'avancado' ? 'active' : ''}" onclick="switchGuiasLevel('avancado')">Avançado (C1+)</button>
    </div>

    <section class="box" id="grammar-book-admin"><div class="small-note">Carregando livros didáticos...</div></section>
    <div id="guias-level-content"></div>
  `;

  await Promise.all([renderGuiasLevelContent(),renderGrammarBookAdmin()]);
}

async function renderGrammarBookAdmin(){
 const root=document.getElementById('grammar-book-admin');if(!root)return;
 const editions=GrammarBook.forLevel(guiasCurrentLevel);
 root.innerHTML='<h3>Livros didáticos — PDF completo</h3><p class="small-note">Cadastre cada edição separadamente. Os alunos poderão baixar os livros deste nível quando os guias estiverem liberados.</p>';
 for(const edition of editions){
  const card=document.createElement('div');
  card.className='lesson-card';
  card.style.marginTop='12px';
  root.appendChild(card);
  renderGrammarBookEditionAdmin(card,edition);
 }
}
async function renderGrammarBookEditionAdmin(card,edition,message=''){
 const title=edition.range+' — '+(edition.language==='pt'?'Português':'Inglês');
 let book;
 try{book=await GrammarBook.read(sb,edition.id);}catch{
  if(card.isConnected){card.innerHTML='<h4>'+title+'</h4><p role="alert">Não foi possível carregar o livro.</p><button class="btn-ghost">Tentar novamente</button>';card.querySelector('button').onclick=()=>renderGrammarBookEditionAdmin(card,edition);}
  return;
 }
 if(!card.isConnected)return;
 card.innerHTML=`<h4>${title}</h4>
 <div class="resource-row"><div class="resource-icon ic-pdf">PDF</div><div class="resource-info"><div class="name">${book?escapeHtml(book.name):'Nenhum livro cadastrado'}</div></div></div>
 <label for="grammar-book-file-${edition.id}">${book?'Substituir PDF':'Selecionar PDF do livro'}</label><input id="grammar-book-file-${edition.id}" type="file" accept=".pdf,application/pdf">
 <div class="row" style="margin-top:12px;"><button type="button" class="btn-dark-sm" data-book-save>${book?'Substituir livro':'Cadastrar livro'}</button>${book?'<button type="button" class="btn-ghost" data-book-get>Baixar livro</button><button type="button" class="btn-ghost" data-book-remove>Remover livro</button>':''}</div>
 <p class="small-note" role="status" aria-live="polite" data-book-feedback>${escapeHtml(message)}</p>`;
 const storage=sb.storage.from(STORAGE_BUCKET),feedback=card.querySelector('[data-book-feedback]'),file=card.querySelector('input');
 const run=async action=>{
  if(card.dataset.busy)return;
  card.dataset.busy='true';
  card.querySelectorAll('button,input').forEach(e=>e.disabled=true);
  feedback.textContent='Aguarde…';
  try{const result=await action();if(card.isConnected)await renderGrammarBookEditionAdmin(card,edition,result);}
  catch(error){if(card.isConnected){feedback.textContent=error.message||'Não foi possível concluir a operação.';card.querySelectorAll('button,input').forEach(e=>e.disabled=false);}}
  finally{delete card.dataset.busy;}
 };
 card.querySelector('[data-book-save]').onclick=async()=>{
  const selected=file.files[0];if(!selected){feedback.textContent='Selecione o PDF do livro.';return;}
  if(book&&!await portalConfirm('Substituir o livro '+title+'?'))return;
  run(async()=>{const result=await GrammarBook.publish(sb,storage,selected,edition.id);const cleaned=await PortalYearEnd.flushDeletedFiles({silent:true});return result.cleanup&&cleaned?'Livro cadastrado com sucesso.':'Livro publicado. Verifique a limpeza da versão anterior no gerenciamento de armazenamento.';});
 };
 if(book){
  card.querySelector('[data-book-get]').onclick=async()=>{try{const current=await GrammarBook.read(sb,edition.id);const url=await GrammarBook.signedDownload(storage,current);GrammarBook.downloadFile(url,current.name);}catch{feedback.textContent='Não foi possível baixar o livro.';}};
  card.querySelector('[data-book-remove]').onclick=async()=>{if(await portalConfirm('Remover o livro '+title+'? As outras edições e unidades serão mantidas.'))run(async()=>{const result=await GrammarBook.unpublish(sb,storage,edition.id);const cleaned=await PortalYearEnd.flushDeletedFiles({silent:true});return result.cleanup&&cleaned?'Livro removido.':'Livro removido do portal. Verifique a limpeza física no gerenciamento de armazenamento.';});};
 }
}

async function setGuiasLock(locked){
  const { error } = await sb.from('app_settings')
    .update({ value: locked ? 'true' : 'false' })
    .eq('key', 'grammar_guides_locked');

  if (error) { portalAlert('Não foi possível atualizar o status.'); console.error(error); return; }
  renderGuiasView();
}

function switchGuiasLevel(level){
  if(document.querySelector('#grammar-book-admin [data-busy]'))return portalAlert('Aguarde a operação do livro antes de trocar de nível.');
  if([...guiasBatchDrafts.values()].some(d=>d.busy))return portalAlert('Aguarde o envio deste nível antes de trocar.');
  guiasCurrentLevel = level;
  renderGuiasView();
}

async function renderGuiasLevelContent(){
  const level = guiasCurrentLevel;
  const container = document.getElementById('guias-level-content');
  container.innerHTML = `<div class="empty-state">Carregando materiais...</div>`;

  let data;
  try{data=await BulkMaterials.loadGrammar(sb,level);}
  catch(error){if(container.isConnected)container.innerHTML='<div class="empty-state">Não foi possível carregar os materiais.</div>';return;}
  if(!container.isConnected||currentView!=='guias'||guiasCurrentLevel!==level)return;
  guiasVisibleMaterials=data;
  const rows = (data || []).map(m => materialRowHtml(m)).join('')
    || `<div class="empty-state">Nenhum material no nível ${GUIAS_LEVEL_LABELS[level]} ainda.</div>`;

  container.innerHTML = `
    <div class="lesson-card">
      <div class="crm-panel-head"><h3>Materiais — ${GUIAS_LEVEL_LABELS[level]}</h3><button type="button" class="btn-ghost" onclick="downloadAdminGrammar(this)" ${data.length?'':'disabled'}>Baixar todos os materiais</button></div>
      ${rows}
    </div>
    <section class="box" id="guias-batch"></section>
  `;
  renderGrammarBatch();
}
function downloadAdminGrammar(button){
 const level=guiasCurrentLevel;
 return BulkMaterials.download(button,async()=>BulkMaterials.grammarEntries(await BulkMaterials.loadGrammar(sb,level)),'Guias de Gramática - '+GUIAS_LEVEL_LABELS[level],{storage:sb.storage.from(STORAGE_BUCKET)});
}
function renderGrammarBatch(){
 const root=document.getElementById('guias-batch');if(!root||currentView!=='guias')return;
 const draft=guiasDraft(),basic=draft.level==='basico',busy=draft.busy,esc=escapeHtml,attr=escapeAttr;
 const used=new Set(draft.rows.map(r=>r.english).filter(Boolean));
 root.innerHTML=`<h3>Adicionar materiais em lote</h3><p class="small-note">Selecione um nível por vez. Reconhece códigos como V1-CH1-U1.1 - EN - STD, identifica o nível e o idioma e ignora versões diferentes de STD (aluno). Os títulos das 189 unidades são preenchidos pelo catálogo oficial e podem ser revisados antes de enviar. ${basic?'Arraste as versões PT e EN juntas; os arquivos codificados são separados e vinculados automaticamente pelo código completo. Para nomes sem código, use os campos de idioma.':'Você pode adicionar um ou vários arquivos de uma vez.'}</p>
 <label>Nível dos materiais<select id="grammar-batch-sublevel" ${busy?'disabled':''}>${GUIAS_SUBLEVELS[draft.level].map(sl=>`<option value="${sl}" ${draft.sublevel===sl?'selected':''}>${sl === 'C1' ? 'C1+' : sl}</option>`).join('')}</select></label>
 <div class="grammar-batch-grid"><label class="grammar-batch-drop" data-grammar-drop="main">${basic?'Arquivos codificados PT + EN / português (PDF)':'Arquivos'} — arraste ou selecione <input type="file" multiple ${basic?'accept=".pdf"':''} ${busy?'disabled':''} data-grammar-files="main"></label>${basic?`<label class="grammar-batch-drop" data-grammar-drop="en">Arquivos em inglês (PDF) — arraste ou selecione <input type="file" multiple accept=".pdf" ${busy?'disabled':''} data-grammar-files="en"></label>`:''}</div>
 <div id="grammar-batch-rows">${draft.rows.length?draft.rows.map((row,i)=>`<div class="grammar-batch-entry"><div><label>Título do material <input data-grammar-title="${i}" value="${attr(row.title)}" ${busy?'disabled':''}></label><p class="small-note">${basic?'PT: ':''}${esc(row.file.name)}${row.meta?' · '+esc(row.meta.sublevel === 'C1' ? 'C1+' : row.meta.sublevel):''}</p>${basic?`<label>Arquivo em inglês<select data-grammar-pair="${i}" ${busy?'disabled':''}><option value="">Selecione o par em inglês</option>${draft.english.map((f,j)=>`<option value="${j}" ${row.english===GrammarBatch.fileKey(f)?'selected':used.has(GrammarBatch.fileKey(f))?'disabled':''}>${esc(f.name)}</option>`).join('')}</select></label>`:''}<label>Link do YouTube (opcional)<input type="url" data-grammar-youtube="${i}" value="${attr(row.youtube)}" ${busy?'disabled':''}></label>${row.error?`<p role="alert" class="small-note">${esc(row.error)}</p>`:''}</div><button type="button" class="btn-ghost" data-grammar-remove="${i}" ${busy?'disabled':''}>Remover</button></div>`).join(''):'<p class="small-note">Nenhum arquivo selecionado.</p>'}</div>
 ${basic&&draft.english.some(f=>!used.has(GrammarBatch.fileKey(f)))?`<div><h4>Arquivos em inglês sem par</h4>${draft.english.map((f,j)=>used.has(GrammarBatch.fileKey(f))?'':`<div class="resource-row"><div class="resource-info"><div class="name">${esc(f.name)}</div></div><button type="button" class="resource-action" data-grammar-remove-en="${j}" ${busy?'disabled':''}>Remover</button></div>`).join('')}</div>`:''}
 <div class="row"><button type="button" class="btn-dark-sm" id="grammar-batch-save" ${busy||!draft.rows.length?'disabled':''}>${busy?'Enviando…':'Enviar '+draft.rows.length+' material(is)'}</button><button type="button" class="btn-ghost" id="grammar-batch-clear" ${busy||!draft.rows.length&&!draft.english.length?'disabled':''}>Limpar seleção</button></div><p class="small-note" role="status" aria-live="polite" id="grammar-batch-feedback">${esc(draft.message)}</p>`;
 root.querySelector('#grammar-batch-sublevel').onchange=e=>{draft.sublevel=e.target.value;};
 const add=(files,lang)=>{GrammarBatch.addFiles(draft,files,lang==='en');renderGrammarBatch();};
 root.querySelectorAll('[data-grammar-files]').forEach(el=>el.onchange=()=>add(el.files,el.dataset.grammarFiles));
 root.querySelectorAll('[data-grammar-drop]').forEach(el=>{
  el.ondragover=e=>{e.preventDefault();if(!busy)el.classList.add('dragging');};el.ondragleave=()=>el.classList.remove('dragging');
  el.ondrop=e=>{e.preventDefault();el.classList.remove('dragging');if(!busy)add(e.dataTransfer.files,el.dataset.grammarDrop);};
 });
 root.querySelectorAll('[data-grammar-title]').forEach(el=>el.oninput=()=>draft.rows[Number(el.dataset.grammarTitle)].title=el.value);
 root.querySelectorAll('[data-grammar-youtube]').forEach(el=>el.oninput=()=>draft.rows[Number(el.dataset.grammarYoutube)].youtube=el.value);
 root.querySelectorAll('[data-grammar-pair]').forEach(el=>el.onchange=()=>{const row=draft.rows[Number(el.dataset.grammarPair)];row.english=el.value===''?null:GrammarBatch.fileKey(draft.english[Number(el.value)]);renderGrammarBatch();});
 root.querySelectorAll('[data-grammar-remove]').forEach(el=>el.onclick=()=>{draft.rows.splice(Number(el.dataset.grammarRemove),1);renderGrammarBatch();});
 root.querySelectorAll('[data-grammar-remove-en]').forEach(el=>el.onclick=()=>{draft.english.splice(Number(el.dataset.grammarRemoveEn),1);renderGrammarBatch();});
 root.querySelector('#grammar-batch-clear').onclick=async()=>{if(await portalConfirm('Limpar os arquivos e títulos ainda não enviados?')){guiasBatchDrafts.set(draft.level,GrammarBatch.newDraft(draft.level));renderGrammarBatch();}};
 root.querySelector('#grammar-batch-save').onclick=()=>uploadGrammarBatch(draft);
}
async function uploadGrammarBatch(draft){
 if([...guiasBatchDrafts.values()].some(d=>d.busy)||currentView!=='guias'||guiasCurrentLevel!==draft.level)return;
 // Validate before ANY upload, including required bilingual pairs and duplicate names.
 let error=GrammarBatch.validation(draft,guiasVisibleMaterials);
 if(error){draft.message=error;renderGrammarBatch();return;}
 const invalid=[...document.querySelectorAll('[data-grammar-youtube]')].find(el=>el.value&&!el.validity.valid);
 if(invalid){invalid.reportValidity();return;}
 draft.busy=true;draft.message='Verificando a lista de materiais…';renderGrammarBatch();
 try{
  const existing=await BulkMaterials.loadGrammar(sb,draft.level);
  error=GrammarBatch.validation(draft,existing);if(error){draft.message=error;return;}
  const storage=sb.storage.from(STORAGE_BUCKET);
  const result=await GrammarBatch.publish(draft,{storage,insert:row=>sb.from('grammar_materials').insert(row),lookup:id=>sb.from('grammar_materials').select('id').eq('id',id).maybeSingle()},(i,n)=>{
   draft.message='Enviando '+i+' de '+n+'…';
   if(currentView==='guias'&&guiasCurrentLevel===draft.level){const feedback=document.getElementById('grammar-batch-feedback');if(feedback)feedback.textContent=draft.message;}
  });
  draft.message=result.success+' material(is) cadastrado(s). '+(result.failed.length?result.failed.length+' com falha; revise e reenvie somente os que ficaram na lista.':'Envio concluído.');
 }catch(error){draft.message='Não foi possível concluir o envio. Confira a lista antes de repetir.';console.error(error);}
 finally{draft.busy=false;if(currentView==='guias'&&guiasCurrentLevel===draft.level)await renderGuiasLevelContent();}
}

function materialRowHtml(m){
  const sublevelBadge = `<div class="resource-icon ic-pdf" style="width:26px;height:26px;font-size:10.5px;flex-shrink:0;">${escapeHtml(m.sublevel === 'C1' ? 'C1+' : (m.sublevel || ''))}</div>`;
  const langBadge = m.file_path_en ? `<span class="pill" style="background:var(--sky-soft);">PT + EN</span>` : '';

  if (m.youtube_link) {
    return `
      <div class="lesson-card" style="padding:12px 16px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${sublevelBadge}
            <div class="name" style="font-weight:600;font-size:14px;">${escapeHtml(m.title)}</div>
            ${langBadge}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="pill" style="background:${m.video_visible ? 'var(--sky-soft)' : 'var(--neutral-soft)'};">${m.video_visible ? 'Vídeo visível' : 'Vídeo oculto'}</span>
            <button class="btn-ghost" onclick="toggleVideoVisible('${m.id}', ${m.video_visible ? 'false' : 'true'})">${m.video_visible ? 'Ocultar link' : 'Exibir link'}</button>
            <button class="resource-action" onclick="deleteGrammarMaterial('${m.id}')">Excluir</button>
          </div>
        </div>
        <div class="row" style="margin-top:8px;">
          <input id="yt-input-${m.id}" value="${escapeAttr(m.youtube_link)}" placeholder="Link do YouTube">
          <button class="btn-ghost" style="flex:0 0 auto;" onclick="saveYoutubeLink('${m.id}')">Salvar link</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="lesson-card" style="padding:12px 16px;margin-bottom:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${sublevelBadge}
          <div class="name" style="font-weight:600;font-size:14px;">${escapeHtml(m.title)}</div>
          ${langBadge}
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn-ghost" onclick="toggleAddVideoForm('${m.id}')">+ Adicionar vídeo</button>
          <button class="resource-action" onclick="deleteGrammarMaterial('${m.id}')">Excluir</button>
        </div>
      </div>
      <div id="add-video-form-${m.id}" class="row" style="margin-top:8px;display:none;">
        <input id="yt-input-${m.id}" placeholder="Colar link do YouTube">
        <button class="btn-dark-sm" style="flex:0 0 auto;" onclick="saveYoutubeLink('${m.id}')">Salvar link</button>
      </div>
    </div>
  `;
}

function toggleAddVideoForm(id){
  const el = document.getElementById(`add-video-form-${id}`);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? 'flex' : 'none';
}

async function saveYoutubeLink(id){
  const input = document.getElementById(`yt-input-${id}`);
  const val = input.value.trim();
  const { error } = await sb.from('grammar_materials').update({ youtube_link: val || null }).eq('id', id);
  if (error) { portalAlert('Não foi possível salvar o link.'); console.error(error); return; }
  await renderGuiasLevelContent();
}

async function toggleVideoVisible(id, newVal){
  const { error } = await sb.from('grammar_materials').update({ video_visible: newVal === 'true' || newVal === true }).eq('id', id);
  if (error) { portalAlert('Não foi possível atualizar.'); console.error(error); return; }
  await renderGuiasLevelContent();
}

async function deleteGrammarMaterial(id){
  if (!await portalConfirm('Excluir este material e seus arquivos em PT e EN? Arquivos utilizados em outros materiais serão preservados.')) return;
  const { data,error } = await sb.from('grammar_materials').delete().eq('id', id).select('id').single();
  if (error||!data) { portalAlert('Não foi possível excluir.'); return; }
  await PortalYearEnd.flushDeletedFiles();
  await renderGuiasLevelContent();
}

let broadcastAttachments = [];

function openComunicados(){
  broadcastAttachments = [];
  currentStudent = null;
  currentView = 'comunicados';
  renderNav();

  document.getElementById('main-content').innerHTML = `
    <div class="topline">
      <div>
        <h1>Comunicados</h1>
        <div class="sub">Envie um aviso por e-mail para os alunos que você escolher</div>
      </div>
    </div>

    <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start;">
      <div class="lesson-card" style="flex:2;min-width:320px;">
        <h3>Novo comunicado</h3>
        <label>Assunto</label>
        <input id="broadcast-subject" placeholder="Ex: Aviso importante sobre as aulas desta semana">
        <label>Mensagem</label>
        <textarea id="broadcast-message" placeholder="Escreva aqui o comunicado..."></textarea>
        <label for="broadcast-file">Anexos (opcional)</label>
        <input id="broadcast-file" type="file" multiple onchange="addBroadcastAttachments(this)">
        <div id="broadcast-attachments" aria-live="polite"></div>
        <div class="small-note" style="margin-bottom:12px;">Selecione um ou mais arquivos. Você pode adicionar outros em seguida ou remover arquivos da lista antes de enviar. Cada anexo terá um link de download válido por 20 dias. Após esse prazo, os arquivos serão removidos automaticamente.</div>
        <button id="broadcast-btn" class="btn-dark-sm" onclick="sendBroadcast()">Enviar comunicado</button>
        <div id="broadcast-feedback" class="feedback"></div>
      </div>

      <div class="lesson-card" style="flex:1;min-width:220px;">
        <h3>Destinatários</h3>
        ${students.length === 0 ? `
          <div class="empty-state">Nenhum aluno cadastrado ainda.</div>
        ` : `
          <label class="broadcast-recipient-row broadcast-recipient-all">
            <input type="checkbox" id="broadcast-select-all" onchange="toggleSelectAllStudents(this.checked)">
            Todos os alunos reais
          </label>
          <div id="broadcast-student-list">
            ${students.map(s => `
              <label class="broadcast-recipient-row">
                <input type="checkbox" class="broadcast-student-checkbox" data-test-profile="${s.is_test_profile ? 'true' : 'false'}" value="${s.id}" onchange="updateSelectAllState()">
                ${escapeHtml(s.full_name || s.email)}${s.is_test_profile ? ' — ' + escapeHtml(TEACHER_TEST_EMAIL) : ''}
              </label>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function toggleSelectAllStudents(checked){
  document.querySelectorAll('.broadcast-student-checkbox:not([data-test-profile="true"])').forEach(cb => { cb.checked = checked; });
}

function updateSelectAllState(){
  const all = document.querySelectorAll('.broadcast-student-checkbox:not([data-test-profile="true"])');
  const checkedCount = document.querySelectorAll('.broadcast-student-checkbox:not([data-test-profile="true"]):checked').length;
  document.getElementById('broadcast-select-all').checked = all.length > 0 && checkedCount === all.length;
}

function addBroadcastAttachments(input){
  for (const file of Array.from(input.files || [])) {
    if (!broadcastAttachments.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) broadcastAttachments.push(file);
  }
  input.value = '';
  renderBroadcastAttachments();
}

function removeBroadcastAttachment(index){
  if (document.getElementById('broadcast-btn')?.disabled) return;
  broadcastAttachments.splice(index, 1);
  renderBroadcastAttachments();
}

function renderBroadcastAttachments(){
  const list = document.getElementById('broadcast-attachments');
  if (!list) return;
  list.innerHTML = broadcastAttachments.map((file,index) => `
    <div class="resource-row">
      <div class="resource-info" style="min-width:0;flex:1;"><div class="name" style="overflow-wrap:anywhere;">${escapeHtml(file.name)}</div></div>
      <button type="button" class="resource-action" onclick="removeBroadcastAttachment(${index})" aria-label="Remover anexo ${index+1}">Remover</button>
    </div>`).join('');
}

async function prepareBroadcastAttachments(files, onProgress){
  const bucket = sb.storage.from(STORAGE_BUCKET);
  const uploaded = [], links = [];
  try {
    for (let i = 0; i < files.length; i++){
      const file = files[i];
      onProgress(i+1, files.length);
      const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `comunicados/v20/${crypto.randomUUID()}_${safeFileName}`;
      const {error: uploadError} = await bucket.upload(filePath,file);
      if (uploadError) throw uploadError;
      uploaded.push(filePath);
      const {data: urlData,error: urlError} = await bucket.createSignedUrl(filePath, 60 * 60 * 24 * 20, { download: file.name });
      if (urlError || !urlData?.signedUrl) throw urlError || Error('Link de anexo indisponível');
      links.push({name:file.name,url:urlData.signedUrl});
    }
  } catch (error) {
    // No message has been sent yet: remove only files uploaded by this attempt.
    if (uploaded.length) try {
      const cleanup = await bucket.remove(uploaded);
      if (cleanup.error) console.error('Falha ao limpar anexos não enviados:',cleanup.error);
    } catch (cleanupError) { console.error('Falha ao limpar anexos não enviados:',cleanupError); }
    throw error;
  }
  return links;
}

function broadcastAttachmentHtml(links){
  if (!links.length) return '';
  return links.map(({name,url}) => `
        <table role="presentation" style="border-collapse:collapse;margin:16px 0 4px;">
          <tr>
            <td style="background-color:${portalEmailBrand().accent};border-radius:7px;">
              <a href="${escapeHtml(url)}" style="display:inline-block;padding:11px 20px;font-size:13.5px;color:#ffffff;text-decoration:none;font-weight:bold;">
                Baixar anexo (${escapeHtml(name)})
              </a>
            </td>
          </tr>
        </table>`).join('')+`
        <p style="font-size:12px;color:${portalEmailBrand().muted};margin:8px 0 0;">${links.length===1?'Este arquivo estará disponível':'Estes arquivos estarão disponíveis'} para download durante 20 dias após o envio deste comunicado.</p>`;
}

async function sendBroadcast(){
  const subjectInput = document.getElementById('broadcast-subject');
  const messageInput = document.getElementById('broadcast-message');
  const subject = subjectInput.value.trim();
  const message = messageInput.value.trim();
  const fileInput = document.getElementById('broadcast-file');
  const files = [...broadcastAttachments];
  const feedbackEl = document.getElementById('broadcast-feedback');

  if (!subject || !message) {
    feedbackEl.className = 'feedback show err';
    feedbackEl.textContent = 'Preencha o assunto e a mensagem.';
    return;
  }

  const selectedIds = Array.from(document.querySelectorAll('.broadcast-student-checkbox:checked')).map(cb => cb.value);
  if (selectedIds.length === 0) {
    feedbackEl.className = 'feedback show err';
    feedbackEl.textContent = 'Selecione ao menos um aluno para receber o comunicado.';
    return;
  }

  const recipients = students.filter(s => selectedIds.includes(s.id));
  // O endereço do perfil de teste é sempre o informado pelo professor.
  // Isso não depende do e-mail do perfil administrador no Supabase.
  const testRecipient = recipients.find(s => s.is_test_profile);
  if (testRecipient) testRecipient.email = TEACHER_TEST_EMAIL;

  const btn = document.getElementById('broadcast-btn');
  if (btn.disabled) return;
  btn.disabled = true;
  fileInput.disabled = true;
  if (!await portalConfirm(`Enviar este comunicado para ${recipients.length} destinatário(s)?${files.length ? '\nAnexos: '+files.length : ''}${testRecipient ? '\nPerfil de teste: ' + TEACHER_TEST_EMAIL : ''}`)) {
    btn.disabled = false;
    fileInput.disabled = false;
    return;
  }

  let attachmentHtml = '';
  try {
    const links = files.length ? await prepareBroadcastAttachments(files,(i,total)=>{btn.textContent=`Enviando anexo (${i}/${total})...`;}) : [];
    attachmentHtml = broadcastAttachmentHtml(links);
  } catch (error) {
    console.error('Falha ao preparar anexos:',error);
    feedbackEl.className = 'feedback show err';
    feedbackEl.textContent = 'Não foi possível preparar todos os anexos. Nenhum comunicado foi enviado. Tente novamente.';
    btn.disabled = false;
    fileInput.disabled = false;
    btn.textContent = 'Enviar comunicado';
    return;
  }

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < recipients.length; i++) {
    const s = recipients[i];
    btn.textContent = `Enviando... (${i + 1}/${recipients.length})`;
    const result = await sendLessonNotification(s.email, s.full_name, message, subject, attachmentHtml);
    if (result.ok) successCount++; else failCount++;
  }

  btn.disabled = false;
  fileInput.disabled = false;
  btn.textContent = 'Enviar comunicado';

  feedbackEl.className = 'feedback show ' + (failCount === 0 ? 'ok' : 'err');
  feedbackEl.textContent = failCount === 0
    ? `Comunicado enviado com sucesso para ${successCount} aluno(s)!`
    : `Enviado para ${successCount} aluno(s). ${failCount} falharam — verifique o console para detalhes.`;

  if (failCount === 0 && document.getElementById('broadcast-file') === fileInput) {
    subjectInput.value = '';
    messageInput.value = '';
    fileInput.value = '';
    broadcastAttachments = [];
    renderBroadcastAttachments();
  }
}

async function refreshStudents(){
  await loadStudents();
  renderNav();
  renderHome();
}

async function openStudent(studentId){
  const student = students.find(s => s.id === studentId);
  if (!student) return;
  currentStudent = student;
  currentView = 'student';
  currentTab = 'calendario';
  renderNav();
  await Promise.all([loadLessonsFor(studentId),refreshPendingCounts()]);
  if(currentView!=='student'||currentStudent?.id!==studentId)return;
  renderStudentDetail();
}

function switchTab(tab){
  const alias=tab==='nova'||tab==='cadastradas'||tab==='resumo'||tab==='geral';
  currentTab = alias?'calendario':tab;
  renderStudentDetail();
  if(tab==='nova')ccOpenSuggested();
  if(tab==='cadastradas')ccLessonHistory();
}

async function loadLessonsFor(studentId){
  window.PortalMaterialIntegrity?.invalidate();
  currentLessonsReady=false;
  const rows=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await sb.from('lessons').select('*, resources(*)').eq('student_id',studentId).order('id',{ascending:true}).range(offset,offset+499);
    if(currentStudent?.id!==studentId)return;
    if(error){console.error(error);currentLessons=[];return;}
    rows.push(...(data||[]));if((data||[]).length<500)break;
  }
  currentLessons=sortLessonsByDate(rows,false);currentLessonsReady=true;
}
function renderStudentDetail(){
  const s = currentStudent;

  const lessonsHtml = currentLessons.map(l => {
    const rows = (l.resources || []).map(r => resourceRowWithEditHtml(l, r)).join('') || `<div class="empty-state">Nenhum material nesta aula ainda.</div>`;

    return `<div class="lesson-card" id="crm-lesson-${escapeAttr(l.id)}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <h3>${escapeHtml(l.title)}</h3>
          <div class="meta">${escapeHtml(l.topic || '')}${l.lesson_date ? ' · ' + formatDate(l.lesson_date) : ''}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          ${l.archived_year!=null?'<span class="small-note">Histórico consolidado</span>':`<button class="btn-ghost" onclick="crmEditLesson('${l.id}')">Editar aula</button>
          <button class="btn-ghost" onclick="openAddMaterialToLesson('${l.id}')">+ Adicionar material</button>
          <button class="resource-action" onclick="deleteLesson('${l.id}')">Excluir aula</button>`}
        </div>
      </div>
      ${rows}
    </div>`;
  }).join('') || `<div class="empty-state">Nenhuma aula cadastrada para ${escapeHtml(s.full_name || s.email)} ainda.</div>`;

  const metrics=crmStudentMetrics(s,currentLessons);
  document.getElementById('main-content').innerHTML = `
    <div class="crm-dossier">
    <div class="crm-dossier-top"><button class="crm-link crm-back" onclick="ccRoster()">← Todos os alunos</button><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-ghost" onclick="crmMaterialSearch(currentStudent.id)">Buscar material</button><button class="btn-ghost" type="button" onclick="adminDownloadStudentMaterials(this)" ${currentLessonsReady&&currentLessons.some(l=>l.student_id===s.id&&l.archived_year==null&&l.resources?.some(r=>r.file_path))?'':'disabled'}>Baixar todos os materiais</button><button class="btn-dark-sm" onclick="switchTab('nova')">${crmIcon('plus')} Cadastrar aula</button></div></div>
    <section class="crm-profile-head crm-dossier-head"><span class="crm-avatar">${s.avatar_url?'<img src="'+escapeAttr(s.avatar_url)+'" alt="" class="crm-dossier-photo">':escapeHtml((s.full_name||s.email||'A').charAt(0).toUpperCase())}</span><div class="crm-dossier-identity"><h1>${escapeHtml(s.full_name||s.email)}</h1><p>${crmPlan(ccData(s))} · ${escapeHtml(s.email||'')}</p><small class="crm-muted">${s.is_test_profile?'Perfil de teste':(s.lesson_weekday?WEEKDAY_LABELS[s.lesson_weekday-1]+' · '+escapeHtml((s.lesson_time||'').slice(0,5)):'Horário habitual não definido')}</small></div><button class="btn-ghost" onclick="openTodayClassCall(currentStudent.id)">${crmIcon('video')} Videochamada</button></section>
    <section class="crm-kpis crm-kpis-three">${crmKpi('Carga anual',metrics.count+'/'+(metrics.target??'—'),'chart')}${crmKpi('Reposições',metrics.pending,'refresh')}${crmKpi('Frequência',metrics.frequency,'calendar')}</section>
    <div class="crm-dossier-layout"><nav class="crm-dossier-nav" aria-label="Ficha do aluno">
    ${[['ACOMPANHAMENTO',[['calendario','Calendário e aulas','calendar'],['atividade','Atividades','chart'],['estudos','Estudos e conquistas','graduation'],['vocab','Vocabulário','book']]],['CAIXA DE ENTRADA',[['assuntos','Temas e materiais','message','materials'],['duvidas','Perguntas','message','questions'],['textos-aluno','Textos para correção','file','texts']]],['CONFIGURAÇÕES',[['perfil','Cadastro','settings']]]].map(([group,items])=>'<div class="crm-dossier-label">'+group+'</div>'+items.map(([k,label,icon,kind])=>'<button class="'+(currentTab===k?'active':'')+'" onclick="switchTab(&quot;'+k+'&quot;)">'+crmIcon(icon)+'<span>'+label+'</span>'+(kind?'<span data-crm-inbox="'+escapeAttr(s.id)+'" data-crm-kind="'+kind+'">'+crmCountBadge(crmInboxFor(s.id)[kind].length,label)+'</span>':'')+'</button>').join('')).join('')}
    </nav><div class="crm-dossier-content">
    <div id="tab-content"></div></div></div></div>
  `;

  if (currentTab === 'vocab') {
    window.renderVocabTab();
  } else if (currentTab === 'estudos') {
    crmStudyTab();
  } else if (currentTab === 'duvidas' || currentTab === 'textos-aluno') {
    crmStudentInboxTab(currentTab);
  } else if (currentTab === 'assuntos' || currentTab === 'pedidos') {
    PortalLessonTopics.mountTeacher(document.getElementById('tab-content'),s.id);
  } else if (currentTab === 'perfil') {
    renderPerfilTab();
  } else if (currentTab === 'calendario') {
    ccRender();
  } else if (currentTab === 'nova') {
    renderNovaAulaTab();
  } else if (currentTab === 'cadastradas') {
    renderAulasCadastradasTab(lessonsHtml);
  } else {
    renderAtividadeTab();
  }
}

function renderPerfilTab(){
  const s = currentStudent;
  if (s.is_test_profile) {
    document.getElementById('tab-content').innerHTML = `
      <div class="box teacher-test-panel">
        <h3>Seu aluno de teste</h3>
        <p>Este perfil usa seu login atual, sem criar outra conta. Aulas, materiais e atividades ficam vinculados ao seu ID, sem entrar nos indicadores dos alunos reais.</p>
        <div class="test-mode-actions">
          <button type="button" class="btn-dark-sm" onclick="enterStudentTestMode()">Abrir visão do aluno →</button>
          <button type="button" class="btn-ghost" onclick="switchTab('nova')">Cadastrar aula de teste</button>
        </div>
        <p class="small-note">Os comunicados selecionados para este perfil chegam a ${escapeHtml(TEACHER_TEST_EMAIL)}. Outros testes não disparam e-mails.</p>
      </div>
      <div class="box"><h3>Mural de conquistas — teste</h3>
        ${window.PortalAchievements?.modern()?PortalAchievements.render(PortalAchievements.simulation(crmAchievementCount(),{completed_grammar_guides:3,submitted_texts:1,completed_membership_years:1}),'pt',{title:false}):buildAchievementsSection(crmAchievementCount(), {title:''}) || '<p class="small-note">Os emblemas aparecem após 10 aulas de teste.</p>'}
      </div>
      <div class="box"><h3>Status de estudo — teste</h3><div id="grammar-status-box">Carregando...</div></div>
    `;
    renderGrammarStatusBox(s.id);
    return;
  }
  document.getElementById('tab-content').innerHTML = `
    <div class="box">
      <h3>Perfil do aluno</h3>
      <div class="row" style="align-items:center;">
        ${s.avatar_url
          ? `<img id="student-avatar-preview" src="${s.avatar_url}" alt="Foto" style="width:56px;height:56px;min-width:56px;border-radius:50%;object-fit:cover;flex:0 0 auto;">`
          : `<div id="student-avatar-preview" style="width:56px;height:56px;min-width:56px;border-radius:50%;background:var(--sky-soft);flex:0 0 auto;"></div>`}
        <input id="student-avatar-file" type="file" accept="image/*">
      </div>
      <div class="row" style="margin-top:12px;">
        <input id="student-name-input" placeholder="Nome completo" value="${escapeAttr(s.full_name || '')}">
        <button class="btn-dark-sm" style="flex:0 0 auto;" onclick="saveStudentName()">Salvar nome</button>
      </div>
    </div>

    <div id="admin-academic-learning" class="box" aria-live="polite">Carregando perfil de aprendizagem...</div>

    <div class="box">
      <h3>Link fixo da aula</h3>
      <div class="small-note" style="margin-top:0;margin-bottom:10px;">Este link fica disponível no perfil do aluno (ex: link de videochamada permanente).</div>
      <div class="row">
        <input id="student-link-input" placeholder="https://..." value="${escapeAttr(s.permanent_lesson_link || '')}" ${s.permanent_lesson_link ? 'disabled' : ''}>
      </div>
      <div class="row" style="margin-top:10px;">
        <button id="link-save-btn" class="btn-dark-sm" style="flex:0 0 auto;${s.permanent_lesson_link ? 'display:none;' : ''}" onclick="saveStudentLink()">Salvar link</button>
        <button id="link-edit-btn" class="btn-ghost" style="flex:0 0 auto;${s.permanent_lesson_link ? '' : 'display:none;'}" onclick="enableLinkEditing()">Editar link</button>
        <button id="link-open-btn" class="btn-ghost" style="flex:0 0 auto;${s.permanent_lesson_link ? '' : 'display:none;'}" onclick="openStudentLink()">Abrir aula</button>
      </div>

      <div style="border-top:1px solid var(--line);margin:20px 0 16px;"></div>

      <h3 style="margin-bottom:6px;">Dia e horário fixo da aula</h3>
      <div class="small-note" style="margin-top:0;margin-bottom:10px;">Usado só como referência (pra você e pro aluno) — e também define a ordem dos alunos na lista ao lado.</div>
      <div class="row">
        <select id="student-weekday-input">
          <option value="">Sem dia definido</option>
          ${WEEKDAY_LABELS.map((label, idx) => `<option value="${idx + 1}" ${s.lesson_weekday === idx + 1 ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
        <input id="student-time-input" type="time" value="${s.lesson_time ? s.lesson_time.slice(0,5) : ''}">
      </div>
      <button class="btn-dark-sm" style="margin-top:10px;" onclick="saveStudentSchedule()">Salvar dia e horário</button>
    </div>

    <div class="box">
      <h3>Redefinir senha do aluno</h3>
      <div class="small-note" style="margin-top:0;margin-bottom:10px;">
        Por segurança, o professor não consegue trocar a senha de outra pessoa diretamente pelo site.
        Digite a nova senha abaixo e clique em "Gerar comando" — copie o comando gerado e cole no
        <b>SQL Editor</b> do Supabase para efetivar a troca.
      </div>
      <div class="row">
        <input id="student-newpass-input" type="password" placeholder="Nova senha (mín. 6 caracteres)">
        <button class="btn-dark-sm" style="flex:0 0 auto;" onclick="generatePasswordSQL()">Gerar comando</button>
      </div>
      <textarea id="password-sql-output" readonly style="display:none;width:100%;margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:7px;font-family:monospace;font-size:12.5px;height:70px;"></textarea>
      <button id="copy-sql-btn" class="btn-ghost" style="display:none;margin-top:8px;" onclick="copyPasswordSQL()">Copiar comando</button>
    </div>
  `;

  document.getElementById('student-avatar-file').addEventListener('change', uploadStudentAvatar);
  void renderAdminAcademicLearning(s);

}

async function renderGrammarStatusBox(studentId){
  const box = document.getElementById('grammar-status-box');
  if (!box) return;

  const { data, error } = await sb
    .from('grammar_material_status')
    .select('status, grammar_materials(title, level, sublevel)')
    .eq('student_id', studentId);

  if (error) { box.innerHTML = `<div class="small-note" style="margin-top:0;">Não foi possível carregar.</div>`; return; }

  const studied = (data || []).filter(r => r.status === 'estudado' && r.grammar_materials);
  const more = (data || []).filter(r => r.status === 'estudar_mais' && r.grammar_materials);

  if (studied.length === 0 && more.length === 0) {
    box.innerHTML = `<div class="small-note" style="margin-top:0;">O aluno ainda não marcou nenhum material.</div>`;
    return;
  }

  const listHtml = (rows, emptyMsg) => rows.length
    ? `<ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.7;">${rows.map(r => `<li>${escapeHtml(r.grammar_materials.title)} <span class="small-note" style="display:inline;">(${GUIAS_LEVEL_LABELS[r.grammar_materials.level] || r.grammar_materials.level})</span></li>`).join('')}</ul>`
    : `<div class="small-note" style="margin-top:0;">${emptyMsg}</div>`;

  box.innerHTML = `
    <div class="row" style="align-items:flex-start;">
      <div>
        <div style="font-size:12px;font-weight:600;color:var(--sage);margin-bottom:6px;">✓ Já estudou</div>
        ${listHtml(studied, 'Nenhum ainda.')}
      </div>
      <div>
        <div style="font-size:12px;font-weight:600;color:var(--amber);margin-bottom:6px;">↻ Precisa estudar mais</div>
        ${listHtml(more, 'Nenhum ainda.')}
      </div>
    </div>
  `;
}

let danielSubTab = 'pending'; // 'pending' | 'answered'

async function openDanielModule(){
  currentStudent = null;
  currentView = 'daniel';
  renderNav();
  await renderDanielModuleView();
}

async function renderDanielModuleView(){
  document.getElementById('main-content').innerHTML = `
    <div class="topline">
      <div>
        <h1>Pergunte ao Daniel</h1>
        <div class="sub">Perguntas enviadas por todos os alunos</div>
      </div>
    </div>

    <div class="role-switch" style="max-width:420px;margin-bottom:20px;">
      <button class="${danielSubTab === 'pending' ? 'active' : ''}" onclick="switchDanielSubTab('pending')">Perguntas a responder</button>
      <button class="${danielSubTab === 'answered' ? 'active' : ''}" onclick="switchDanielSubTab('answered')">Perguntas respondidas</button>
    </div>

    <div id="daniel-module-content"></div>
  `;

  await renderDanielModuleList();
}

function switchDanielSubTab(tab){
  danielSubTab = tab;
  renderDanielModuleView();
}

async function renderDanielModuleList(){
  const container = document.getElementById('daniel-module-content');
  container.innerHTML = `<div class="empty-state">Carregando perguntas...</div>`;

  let query = sb.from('daniel_questions').select('*, profiles(full_name, email)').order('created_at', { ascending: false });
  query = danielSubTab === 'pending' ? query.is('answer', null) : query.not('answer', 'is', null);

  const { data, error } = await query;

  if (error) {
    container.innerHTML = `<div class="empty-state">Não foi possível carregar as perguntas.</div>`;
    console.error(error);
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = `<div class="empty-state">${danielSubTab === 'pending' ? 'Nenhuma pergunta pendente no momento.' : 'Nenhuma pergunta respondida ainda.'}</div>`;
    return;
  }

  container.innerHTML = data.map(q => danielModuleRowHtml(q)).join('');
}

function danielModuleRowHtml(q){
  const isTest = !!teacherTestProfile && q.student_id === teacherTestProfile.id;
  const studentName = isTest ? TEACHER_TEST_NAME : ((q.profiles && (q.profiles.full_name || q.profiles.email)) || 'Aluno');
  const studentEmail = isTest ? TEACHER_TEST_EMAIL : (q.profiles ? q.profiles.email : '');
  const dateStr = new Date(q.created_at).toLocaleDateString('pt-BR');

  if (q.answer) {
    return `
      <details class="lesson-card">
        <summary style="cursor:pointer;font-weight:600;font-size:15px;list-style:none;display:flex;align-items:center;justify-content:space-between;">
          <span>${escapeHtml(studentName)} — ${escapeHtml(q.subject)}</span>
          <span class="pill" style="background:var(--sky-soft);">Respondida</span>
        </summary>
        <div style="margin-top:16px;">
          <div class="meta">Enviada em ${dateStr}</div>
          <p style="font-size:14px;margin:10px 0;">${escapeHtml(q.question)}</p>
          <label>Resposta</label>
          <textarea id="answer-${q.id}">${escapeHtml(q.answer)}</textarea>
          <div class="row">
            <button class="btn-dark-sm" onclick="updateAnswerNoEmail('${q.id}')">Editar resposta</button>
            <button class="btn-ghost" onclick="deleteQuestionByAdmin('${q.id}')">Excluir pergunta</button>
          </div>
        </div>
      </details>
    `;
  }

  return `
    <div class="lesson-card">
      <h3 style="margin:0 0 4px;">${escapeHtml(studentName)}</h3>
      <div class="meta">${escapeHtml(q.subject)}${studentEmail ? ' · ' + escapeHtml(studentEmail) : ''} · Enviada em ${dateStr}</div>
      <p style="font-size:14px;margin:10px 0;">${escapeHtml(q.question)}</p>
      <label>Sua resposta</label>
      <textarea id="answer-${q.id}" placeholder="Escreva a resposta para o aluno..."></textarea>
      <div class="row">
        <button class="btn-dark-sm" onclick="answerQuestionModule('${q.id}', '${escapeHtml(q.subject).replace(/'/g, "\\'")}', '${q.student_id}')">Responder ao aluno</button>
        <button class="btn-ghost" onclick="deleteQuestionByAdmin('${q.id}')">Excluir pergunta</button>
      </div>
    </div>
  `;
}

async function answerQuestionModule(questionId, subject, studentId){
  const answer = document.getElementById(`answer-${questionId}`).value.trim();
  if (!answer) { portalAlert('Escreva uma resposta antes de enviar.'); return; }

  const { error } = await sb.from('daniel_questions')
    .update({ answer, answered_at: new Date().toISOString() })
    .eq('id', questionId);

  if (error) { portalAlert('Não foi possível salvar a resposta.'); console.error(error); return; }

  // Avisa o aluno dentro do próprio portal (sininho ao lado de "Pergunte ao Daniel")
  try { await sb.from('notifications').insert({ student_id: studentId, type: 'daniel_answered' }); } catch (e) { console.error('Erro ao criar notificação:', e); }

  if (teacherTestProfile && studentId === teacherTestProfile.id) {
    portalAlert('Resposta salva. A notificação está disponível no modo aluno de teste.');
    renderDanielModuleList();
    await refreshPendingCounts();
    renderNav();
    return;
  }
  const { data: studentProfile } = await sb.from('profiles').select('email, full_name').eq('id', studentId).single();

  if (studentProfile) {
    const emailResult = await sendLessonNotification(
      studentProfile.email,
      studentProfile.full_name,
      `Sua pergunta sobre "${subject}" foi respondida. Confira no portal!`,
      `Sua pergunta sobre ${subject} foi respondida`
    );
    if (!emailResult.ok) {
      portalAlert('Resposta salva, mas não foi possível enviar o e-mail avisando o aluno.');
    } else {
      portalAlert('Resposta enviada ao aluno!');
    }
  }

  renderDanielModuleList();
  await refreshPendingCounts();
  renderNav();
}

async function updateAnswerNoEmail(questionId){
  const answer = document.getElementById(`answer-${questionId}`).value.trim();
  if (!answer) { portalAlert('A resposta não pode ficar vazia.'); return; }

  const { error } = await sb.from('daniel_questions').update({ answer }).eq('id', questionId);
  if (error) { portalAlert('Não foi possível salvar a alteração.'); console.error(error); return; }

  renderDanielModuleList();
}

async function deleteQuestionByAdmin(questionId){
  if (!await portalConfirm('Excluir esta pergunta? O aluno não será notificado.')) return;

  const { error } = await sb.from('daniel_questions').delete().eq('id', questionId);
  if (error) { portalAlert('Não foi possível excluir.'); console.error(error); return; }

  renderDanielModuleList();
  await refreshPendingCounts();
  renderNav();
}

async function renderAtividadeTab(){
  document.getElementById('tab-content').innerHTML = `<div class="empty-state">Carregando atividades...</div>`;

  const { data, error } = await sb
    .from('activity_log')
    .select('*')
    .eq('student_id', currentStudent.id)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    document.getElementById('tab-content').innerHTML = `<div class="empty-state">Não foi possível carregar as atividades.</div>`;
    console.error(error);
    return;
  }

  if (!data || data.length === 0) {
    document.getElementById('tab-content').innerHTML = `<div class="empty-state">Nenhuma atividade registrada ainda para ${escapeHtml(currentStudent.full_name || currentStudent.email)}.</div>`;
    return;
  }

  const rows = data.map(log => {
    const dt = new Date(log.created_at);
    const dateStr = dt.toLocaleDateString('pt-BR');
    const timeStr = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const label = ACTIVITY_LABELS[log.action] || log.action;
    return `
      <div class="resource-row">
        <div class="resource-icon ic-rep" style="width:26px;height:26px;font-size:10px;flex-shrink:0;">${dt.getDate()}</div>
        <div class="resource-info">
          <div class="name">${escapeHtml(label)}${log.details ? ' — ' + escapeHtml(log.details) : ''}</div>
          <div class="desc">${dateStr} às ${timeStr}</div>
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('tab-content').innerHTML = `
    <div class="lesson-card">
      <h3>Atividade recente</h3>
      <div class="meta">Mostrando as últimas ${data.length} ações registradas</div>
      ${rows}
    </div>
  `;
}

async function renderPedidosTab(){
  document.getElementById('tab-content').innerHTML = `<div class="empty-state">Carregando pedidos...</div>`;

  const { data, error } = await sb
    .from('material_requests')
    .select('*')
    .eq('student_id', currentStudent.id)
    .order('created_at', { ascending: false });

  if (error) {
    document.getElementById('tab-content').innerHTML = `<div class="empty-state">Não foi possível carregar os pedidos.</div>`;
    return;
  }

  if (!data || data.length === 0) {
    document.getElementById('tab-content').innerHTML = `<div class="empty-state">${escapeHtml(currentStudent.full_name || currentStudent.email)} ainda não enviou nenhum pedido de material.</div>`;
    return;
  }

  const html = data.map(r => `
    <div class="lesson-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <h3>Para ${formatDate(r.requested_date)}</h3>
          <div class="meta">Enviado em ${new Date(r.created_at).toLocaleDateString('pt-BR')}</div>
        </div>
        <button class="resource-action" onclick="deleteMaterialRequest('${r.id}')">Excluir</button>
      </div>
      ${r.notes ? `<p style="font-size:14px;margin:10px 0;">${escapeHtml(r.notes)}</p>` : ''}
      ${r.external_link ? renderMaterialExternalLink(r.external_link) : ''}
      ${r.file_path ? `<div class="resource-row"><div class="resource-icon ic-pdf">Arq</div><div class="resource-info"><div class="name">${escapeHtml(r.file_name || 'Arquivo enviado')}</div></div>${isPdfPath(r.file_path) ? `<button class="resource-action" onclick="previewFile('${r.file_path}')">Visualizar</button>` : ''}<button class="resource-action" onclick="downloadRequestFile('${r.file_path}')">Baixar</button></div>` : ''}
    </div>
  `).join('');

  document.getElementById('tab-content').innerHTML = html;
}

async function deleteMaterialRequest(id){
  if (!await portalConfirm('Excluir este pedido de material?')) return;
  const { data,error } = await sb.from('material_requests').delete().eq('id', id).select('id').single();
  if (error||!data) { portalAlert('Não foi possível excluir.'); return; }
  await PortalYearEnd.flushDeletedFiles();
  renderPedidosTab();
  await refreshPendingCounts();
  renderNav();
}

async function downloadRequestFile(filePath){
  const displayName = filePath.split('/').pop().replace(/^\d+_/, '');
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(filePath, 60 * 10, { download: displayName });
  if (error || !data) { portalAlert('Não foi possível baixar este arquivo.'); return; }
  window.location.href = data.signedUrl;
}

async function downloadLessonResource(filePath,standardName){
  const displayName = standardName||filePath.split('/').pop().replace(/^\d+_/, '');
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(filePath, 60 * 10, { download: displayName });
  if (error || !data) { portalAlert('Não foi possível baixar este arquivo.'); return; }
  window.location.href = data.signedUrl;
}

let resourceRowCount = 0;

function suggestedLessonTitle(){
  // Sugestão editável: o professor pode usar qualquer título.
  const lessonNumbers = currentLessons.map(l => {
    const match = (l.title || '').match(/(?:Aula|Class)\s*#?\s*(\d+)/i);
    return match ? Number(match[1]) : 0;
  });
  const next = Math.max(currentLessons.length, ...lessonNumbers, 0) + 1;
  return 'Class #' + String(next).padStart(2, '0');
}

function renderNovaAulaTab(){
  resourceRowCount = 0;
  quickLessonFiles = [];
  const today = new Date();
  const localDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');

  document.getElementById('tab-content').innerHTML = `
    <div class="box">
      <h3>+ Cadastrar aula e materiais</h3>
      <div class="small-note" style="margin-top:0;">Crie a aula e envie slides, PDFs, exercícios ou relatórios em uma única etapa. Os arquivos são opcionais — você pode adicioná-los depois.</div>
      <div class="row">
        <input id="new-lesson-title" value="${escapeAttr(suggestedLessonTitle())}" placeholder="Título da aula">
        <input id="new-lesson-topic" placeholder="Tópico da aula">
        <input id="new-lesson-date" type="date" value="${localDate}">
      </div>
      <div style="margin-top:16px;">
        <label for="new-lesson-files" style="display:block;font-weight:600;margin-bottom:8px;">Materiais desta aula (opcional)</label>
        <input id="new-lesson-files" type="file" multiple style="display:none;" onchange="addQuickLessonFiles(this.files)" aria-label="Escolher materiais da aula">
        <div id="quick-upload-dropzone" style="border:2px dashed var(--sky);border-radius:12px;padding:22px 16px;text-align:center;transition:background .15s,border-color .15s;">
          <div style="font-size:26px;margin-bottom:8px;" aria-hidden="true">📁</div>
          <div style="font-weight:600;">Arraste e solte seus arquivos aqui</div>
          <div class="small-note" style="margin:7px 0 12px;">Adicione de pastas diferentes, em quantas etapas quiser. Os arquivos serão acumulados.</div>
          <button type="button" class="btn-ghost" onclick="document.getElementById('new-lesson-files').click()">+ Adicionar arquivos</button>
        </div>
        <div class="small-note" style="margin-top:8px;">Confira o tipo dos arquivos ou remova algum antes de salvar a aula.</div>
        <div id="quick-upload-files"></div>
      </div>
      <div style="margin-top:16px;">
        <button id="create-lesson-btn" class="btn-dark-sm" onclick="createLesson()">Salvar aula e materiais</button>
      </div>
      <div id="create-lesson-feedback" class="feedback" role="status" aria-live="polite"></div>
    </div>

    <div class="box" id="existing-lesson-materials">
      <h3>+ Adicionar materiais a uma aula já cadastrada</h3>
      <div class="small-note" style="margin-top:0;">Para enviar um relatório de desempenho depois dos slides, selecione a aula existente. Os arquivos anteriores serão mantidos.</div>
      <div class="row">
        <select id="resource-lesson" aria-label="Escolha a aula">
          ${currentLessons.map(l => `<option value="${l.id}">${escapeHtml(l.title)}</option>`).join('')}
        </select>
      </div>
      <div id="resource-rows-container"></div>
      <div style="margin-top:6px;">
        <button class="btn-ghost" onclick="addResourceRow()">+ Adicionar mais</button>
      </div>
      <div style="margin-top:12px;">
        <button id="upload-btn" class="btn-dark-sm" onclick="uploadResources()" ${currentLessons.length === 0 ? 'disabled' : ''}>
          ${currentLessons.length === 0 ? 'Cadastre uma aula primeiro' : 'Enviar materiais'}
        </button>
      </div>
      <div id="upload-feedback" class="feedback" role="status" aria-live="polite"></div>
    </div>
  `;

  const dropzone = document.getElementById('quick-upload-dropzone');
  if (dropzone) {
    let dragDepth = 0;
    const highlight = active => {
      dropzone.style.background = active ? 'var(--surface-hover, rgba(80,150,220,.12))' : '';
      dropzone.style.borderColor = active ? 'var(--primary, #2676bd)' : 'var(--sky)';
    };
    dropzone.addEventListener('dragenter', event => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      dragDepth++;
      highlight(true);
    });
    dropzone.addEventListener('dragover', event => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      highlight(true);
    });
    dropzone.addEventListener('dragleave', event => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) highlight(false);
    });
    dropzone.addEventListener('drop', event => {
      event.preventDefault();
      event.stopPropagation();
      dragDepth = 0;
      highlight(false);
      if (event.dataTransfer?.files?.length) addQuickLessonFiles(event.dataTransfer.files);
    });
  }

  const container = document.getElementById('resource-rows-container');
  for (let i = 0; i < 3; i++) {
    resourceRowCount++;
    container.insertAdjacentHTML('beforeend', resourceRowHtml(resourceRowCount));
  }
}



function addQuickLessonFiles(fileList){
  if (!fileList || !fileList.length) return;
  for (const file of Array.from(fileList)) {
    quickLessonFiles.push({ file, type: inferQuickResourceType(file.name) });
  }
  // Permite selecionar novamente o mesmo arquivo, mesmo após excluí-lo da lista.
  const input = document.getElementById('new-lesson-files');
  if (input) input.value = '';
  renderQuickUploadFiles();
}

function setQuickLessonFileType(index, type){
  if (quickLessonFiles[index] && Object.prototype.hasOwnProperty.call(TYPE_LABELS, type)) {
    quickLessonFiles[index].type = type;
  }
}

function removeQuickLessonFile(index){
  quickLessonFiles.splice(index, 1);
  renderQuickUploadFiles();
}

function renderQuickUploadFiles(){
  const box = document.getElementById('quick-upload-files');
  if (!box) return;
  if (!quickLessonFiles.length) {
    box.innerHTML = '<div class="small-note" style="margin-top:10px;">Nenhum arquivo adicionado. Você também pode salvar a aula sem materiais.</div>';
    return;
  }
  box.innerHTML = `<div class="small-note" style="margin-top:10px;">${quickLessonFiles.length} arquivo(s) selecionado(s)</div>` +
    quickLessonFiles.map(({ file, type }, index) => `
    <div class="row" style="align-items:center;margin-top:10px;gap:10px;">
      <div style="flex:2;min-width:160px;overflow-wrap:anywhere;font-size:13px;">${escapeHtml(file.name)}</div>
      <select id="quick-file-type-${index}" style="flex:1;min-width:140px;" aria-label="Tipo do arquivo ${escapeAttr(file.name)}" onchange="setQuickLessonFileType(${index}, this.value)">
        ${Object.entries(TYPE_LABELS).map(([key,label]) => `<option value="${key}" ${key === type ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
      <button type="button" class="resource-action" onclick="removeQuickLessonFile(${index})" aria-label="Remover arquivo ${escapeAttr(file.name)}">Remover</button>
    </div>
  `).join('');
}

// Leva diretamente à área de anexos sem alterar a aula escolhida nem apagar os materiais existentes.
function openAddMaterialToLesson(lessonId){
 const lesson=currentLessons.find(l=>l.id===lessonId);if(!lesson)return;
 if(lesson.group_id)return tgOpenDate(lesson.group_id,lesson.lesson_date);
 currentTab='calendario';renderStudentDetail();ccJump(lesson.lesson_date);
}
function resourceRowHtml(rowIndex){
  return `
    <div class="lesson-card" id="resource-row-${rowIndex}" style="padding:14px 16px;margin-bottom:10px;">
      <div class="row">
        <select id="resource-type-${rowIndex}">
          ${Object.entries(TYPE_LABELS).map(([type,label]) => `<option value="${type}">${label}</option>`).join('')}
        </select>
        <input id="resource-file-${rowIndex}" type="file" onchange="suggestExistingResourceType(${rowIndex}, this.files)">
      </div>
    </div>
  `;
}

function suggestExistingResourceType(rowIndex, fileList){
  if (!fileList || !fileList.length) return;
  const select = document.getElementById(`resource-type-${rowIndex}`);
  if (select) select.value = inferQuickResourceType(fileList[0].name);
}

function addResourceRow(){
  resourceRowCount++;
  document.getElementById('resource-rows-container').insertAdjacentHTML('beforeend', resourceRowHtml(resourceRowCount));
}

async function uploadResources(){
  const lessonId = document.getElementById('resource-lesson').value;
  if (!lessonId) { portalAlert('Cadastre uma aula antes de enviar materiais.'); return; }

  const lesson = currentLessons.find(l => l.id === lessonId);
  const lessonTitle = lesson ? lesson.title : 'Aula';

  // Monta a lista de linhas preenchidas (só as que têm arquivo escolhido)
  const rowsToUpload = [];
  for (let i = 1; i <= resourceRowCount; i++) {
    const fileInput = document.getElementById(`resource-file-${i}`);
    if (!fileInput || !fileInput.files[0]) continue; // linha vazia, ignora

    const type = document.getElementById(`resource-type-${i}`).value;
    rowsToUpload.push({
      type,
      name: `${lessonTitle} - ${TYPE_LABELS[type]}`,
      file: fileInput.files[0]
    });
  }

  if (rowsToUpload.length === 0) { portalAlert('Escolha ao menos um arquivo para enviar.'); return; }

  const btn = document.getElementById('upload-btn');
  const feedbackEl = document.getElementById('upload-feedback');
  btn.disabled = true;

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < rowsToUpload.length; i++) {
    const r = rowsToUpload[i];
    btn.textContent = `Enviando... (${i + 1}/${rowsToUpload.length})`;

    const safeFileName = r.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${currentStudent.id}/${lessonId}/${Date.now()}_${i}_${safeFileName}`;

    const { error: uploadError } = await sb.storage.from(STORAGE_BUCKET).upload(filePath, r.file);
    if (uploadError) { failCount++; console.error(uploadError); continue; }

    const { error: insertError } = await sb.from('resources').insert({
      lesson_id: lessonId, type: r.type, name: r.name, file_path: filePath
    });
    if (insertError) { failCount++; console.error(insertError); continue; }

    successCount++;
  }

  btn.disabled = false;
  btn.textContent = 'Enviar materiais';

  feedbackEl.className = 'feedback show ' + (failCount === 0 ? 'ok' : 'err');
  feedbackEl.textContent = failCount === 0
    ? `${successCount} material(is) enviado(s) com sucesso!`
    : `${successCount} enviado(s), ${failCount} falharam. Verifique o console para detalhes.`;

  // Avisa o aluno dentro do próprio portal (sininho ao lado de "Minhas aulas")
  if (successCount > 0) {
    try { await sb.from('notifications').insert({ student_id: currentStudent.id, type: 'new_lesson' }); } catch (e) { console.error('Erro ao criar notificação:', e); }
  }

  await loadLessonsFor(currentStudent.id);
  renderStudentDetail();
}

function renderAulasCadastradasTab(lessonsHtml){
  document.getElementById('tab-content').innerHTML = `
    <div class="box" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div>
        <h3 style="margin:0 0 4px;">Notificar aluno por e-mail</h3>
        <div class="small-note" style="margin-top:0;">Envia: "Os dados da sua última aula já estão disponíveis no portal!"</div>
      </div>
      ${currentStudent.is_test_profile ? '<span class="small-note">Aulas de teste: apenas notificação interna.</span>' : '<button class="btn-dark-sm" style="flex:0 0 auto;" onclick="notifyStudentAboutLesson()">Enviar e-mail ao aluno</button>'}
    </div>

    ${lessonsHtml}
  `;
}


async function renderAdminAcademicLearning(student){
 const root=document.getElementById('admin-academic-learning');
 if(!root||student.is_test_profile)return;
 const read=async table=>{
  const {data,error}=await sb.from(table).select('*').eq('student_id',student.id).maybeSingle();
  if(error)throw error;return data||{};
 };
 const [academic,learning]=await Promise.allSettled([read('student_academic_profiles'),read('student_learning_profiles')]);
 if(!root.isConnected||currentStudent?.id!==student.id)return;
 const a=academic.status==='fulfilled'?academic.value:{},l=learning.status==='fulfilled'?learning.value:{};
 const levels=['A1','A2','B1','B2','C1','C2'];
 root.innerHTML=`<h3>Identificação acadêmica</h3>
 <p class="small-note">Dados exibidos no perfil do aluno. A data de ingresso é o início real das aulas, não a data de criação da conta.</p>
 ${academic.status==='fulfilled'?`<form id="admin-academic-form">
 <label for="academic-level">Nível atual</label><select id="academic-level"><option value="">Ainda não definido</option>${levels.map(level=>`<option value="${level}" ${a.proficiency_level===level?'selected':''}>${level}</option>`).join('')}</select>
 <label for="academic-since">Aluno desde</label><input type="date" id="academic-since" min="1900-01-01" max="${adminToday().date}" value="${escapeAttr(a.student_since||'')}">
 <button class="btn-dark-sm" type="submit" style="margin-top:12px;">Salvar identificação acadêmica</button><p id="academic-feedback" role="status" class="small-note"></p></form>`:'<p>Não foi possível carregar a identificação acadêmica.</p>'}
 <div style="border-top:1px solid var(--line);margin:20px 0 16px;"></div><h3>Learning Profile</h3><p class="small-note">Preferências informadas pelo aluno.</p>
 ${learning.status==='fulfilled'?['main_goal','interests','priorities'].map((key,i)=>`<div style="margin-top:12px;"><strong>${['Objetivo principal','Áreas de interesse','Prioridades de aprendizagem'][i]}</strong><p style="white-space:pre-wrap;overflow-wrap:anywhere;">${escapeHtml(l[key]||'Ainda não informado')}</p></div>`).join(''):'<p>Não foi possível carregar o perfil de aprendizagem.</p>'}`;
 const form=root.querySelector('#admin-academic-form');
 if(!form)return;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!root.isConnected||currentStudent?.id!==student.id||student.is_test_profile)return;
  const feedback=root.querySelector('#academic-feedback'),button=form.querySelector('button');
  const values={student_id:student.id,proficiency_level:root.querySelector('#academic-level').value||null,student_since:root.querySelector('#academic-since').value||null};
  button.disabled=true;
  try{
   const {data,error}=await sb.from('student_academic_profiles').upsert(values,{onConflict:'student_id'}).select('student_id').single();
   if(error||!data)throw error||Error('not saved');
   feedback.textContent='Identificação acadêmica salva.';
  }catch(_){feedback.textContent='Não foi possível salvar. Tente novamente.';}finally{button.disabled=false;}
 });
}

async function uploadStudentAvatar(e){
  if (currentStudent && currentStudent.is_test_profile) return;
  const file = e.target.files[0];
  if (!file) return;

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const filePath = `${currentStudent.id}/avatar.${ext}`;

  const { error: uploadError } = await sb.storage
    .from(AVATARS_BUCKET)
    .upload(filePath, file, { upsert: true });

  if (uploadError) { portalAlert('Não foi possível enviar a foto.'); return; }

  const { data: urlData } = sb.storage.from(AVATARS_BUCKET).getPublicUrl(filePath);
  const publicUrl = urlData.publicUrl + '?t=' + Date.now();

  const { error: updateError } = await sb.from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', currentStudent.id);

  if (updateError) { portalAlert('Foto enviada, mas não foi possível salvar.'); return; }

  currentStudent.avatar_url = publicUrl;
  const idx = students.findIndex(s => s.id === currentStudent.id);
  if (idx >= 0) students[idx].avatar_url = publicUrl;
  renderStudentDetail();
}

async function notifyStudentAboutLesson(){
  const student=currentStudent;
  if (!student || student.is_test_profile) return;
  const confirmed = await portalConfirm(
    `Enviar e-mail para ${student.email} avisando que os dados da última aula estão disponíveis?`
  );
  if (!confirmed) return;

  const result = await sendLessonNotification(
    student.email,
    student.full_name,
    'Os dados da sua última aula já estão disponíveis no portal!'
  );

  if (result.ok) {
    portalAlert('E-mail enviado com sucesso!');
  } else {
    portalAlert('Não foi possível enviar o e-mail. Verifique a configuração do EmailJS.');
  }
}

async function saveStudentLink(){
  if (currentStudent && currentStudent.is_test_profile) return;
  const link = document.getElementById('student-link-input').value.trim();
  const { error } = await sb.from('profiles').update({ permanent_lesson_link: link }).eq('id', currentStudent.id);
  if (error) { portalAlert('Não foi possível salvar o link.'); return; }
  currentStudent.permanent_lesson_link = link;
  const idx = students.findIndex(s => s.id === currentStudent.id);
  if (idx >= 0) students[idx].permanent_lesson_link = link;
  renderPerfilTab();
}

async function saveStudentSchedule(){
  if (currentStudent && currentStudent.is_test_profile) return;
  const weekdayRaw = document.getElementById('student-weekday-input').value;
  const timeRaw = document.getElementById('student-time-input').value;

  const lesson_weekday = weekdayRaw ? parseInt(weekdayRaw, 10) : null;
  const lesson_time = timeRaw || null;

  const { error } = await sb.from('profiles')
    .update({ lesson_weekday, lesson_time })
    .eq('id', currentStudent.id);

  if (error) { portalAlert('Não foi possível salvar o dia/horário.'); console.error(error); return; }

  currentStudent.lesson_weekday = lesson_weekday;
  currentStudent.lesson_time = lesson_time;
  const idx = students.findIndex(s => s.id === currentStudent.id);
  if (idx >= 0) { students[idx].lesson_weekday = lesson_weekday; students[idx].lesson_time = lesson_time; }

  sortStudentsBySchedule();
  renderNav();
  portalAlert('Dia e horário salvos!');
}

function enableLinkEditing(){
  document.getElementById('student-link-input').disabled = false;
  document.getElementById('student-link-input').focus();
  document.getElementById('link-save-btn').style.display = 'inline-block';
  document.getElementById('link-edit-btn').style.display = 'none';
}

function openStudentLink(){
  const link = currentStudent.permanent_lesson_link;
  if (!link) return;
  window.open(link, '_blank');
}

function generatePasswordSQL(){
  if (currentStudent && currentStudent.is_test_profile) return;
  const pass = document.getElementById('student-newpass-input').value;
  if (pass.length < 6) { portalAlert('Digite uma senha com pelo menos 6 caracteres.'); return; }

  const sql = `update auth.users set encrypted_password = crypt('${pass.replace(/'/g,"''")}', gen_salt('bf')), email_confirmed_at = now() where email = '${currentStudent.email.replace(/'/g,"''")}';`;

  const box = document.getElementById('password-sql-output');
  box.style.display = 'block';
  box.value = sql;
  document.getElementById('copy-sql-btn').style.display = 'inline-block';
}

async function copyPasswordSQL(){
  const box = document.getElementById('password-sql-output');
  await navigator.clipboard.writeText(box.value);
  const btn = document.getElementById('copy-sql-btn');
  const old = btn.textContent;
  btn.textContent = 'Copiado!';
  setTimeout(() => { btn.textContent = old; }, 1500);
}

async function saveStudentName(){
  if (currentStudent && currentStudent.is_test_profile) return;
  const name = document.getElementById('student-name-input').value.trim();
  const { error } = await sb.from('profiles').update({ full_name: name }).eq('id', currentStudent.id);
  if (error) { portalAlert('Não foi possível salvar o nome.'); return; }
  currentStudent.full_name = name;
  const idx = students.findIndex(s => s.id === currentStudent.id);
  if (idx >= 0) students[idx].full_name = name;
  renderNav();
  renderStudentDetail();
}

async function createLesson(){
  const title = document.getElementById('new-lesson-title').value.trim();
  const topic = document.getElementById('new-lesson-topic').value.trim();
  const date = document.getElementById('new-lesson-date').value || null;
  // Mantém arquivos de seleções anteriores e os respectivos tipos escolhidos.
  const files = quickLessonFiles.slice();
  const btn = document.getElementById('create-lesson-btn');
  const feedback = document.getElementById('create-lesson-feedback');

  if (!title) {
    feedback.className = 'feedback show err';
    feedback.textContent = 'Dê um título para a aula.';
    return;
  }

  const studentId = currentStudent.id;
  if(ccHasDirtyForMember(studentId)){portalAlert('Salve o calendário antes de cadastrar aulas.');return;}
  const calendarEvent=date&&ccData(currentStudent).events[date];
  if(date&&ccGroupForDate(studentId,date)){portalAlert('Esta aula pertence à turma. Cadastre os materiais pelo painel de turmas.');return;}
  if(calendarEvent&&(calendarEvent.skip||calendarEvent.status==='rescheduled')){portalAlert('Esta data foi excluída ou reagendada no calendário. Escolha a data correta.');return;}
  btn.disabled = true;
  btn.textContent = 'Salvando aula...';

  const { data: lesson, error } = await sb.from('lessons')
    .insert({ student_id: studentId, title, topic, lesson_date: date })
    .select('id')
    .single();

  if (error || !lesson) {
    console.error(error);
    feedback.className = 'feedback show err';
    feedback.textContent = 'Não foi possível salvar a aula. Tente novamente.';
    btn.disabled = false;
    btn.textContent = 'Salvar aula e materiais';
    return;
  }

  let successes = 0;
  const failures = [];
  for (let i = 0; i < files.length; i++) {
    const { file, type } = files[i];
    btn.textContent = `Enviando materiais (${i + 1}/${files.length})...`;
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${studentId}/${lesson.id}/${Date.now()}_${i}_${safeFileName}`;
    const { error: uploadError } = await sb.storage.from(STORAGE_BUCKET).upload(filePath, file);
    if (uploadError) {
      console.error(uploadError);
      failures.push(file.name);
      continue;
    }
    const { error: insertError } = await sb.from('resources').insert({
      lesson_id: lesson.id, type, name: `${title} - ${TYPE_LABELS[type]}`, file_path: filePath
    });
    if (insertError) {
      console.error(insertError);
      // Evita arquivos órfãos quando o registro no banco falha.
      await sb.storage.from(STORAGE_BUCKET).remove([filePath]);
      failures.push(file.name);
      continue;
    }
    successes++;
  }

  // Uma única notificação, depois de concluir o cadastro, sem duplicar avisos por arquivo.
  const { error: notificationError } = await sb.from('notifications').insert({ student_id: studentId, type: 'new_lesson' });
  if (notificationError) console.error('Não foi possível notificar o aluno:', notificationError);

  await loadLessonsFor(studentId);
  if (failures.length) {
    // Mantém o formulário visível com os arquivos escolhidos para que o professor saiba o que falhou.
    feedback.className = 'feedback show err';
    feedback.textContent = `Aula cadastrada e ${successes} material(is) enviado(s). Falha em: ${failures.join(', ')}. Para reenviar, utilize a seção "Adicionar materiais a uma aula já cadastrada" abaixo.`;
    const selector = document.getElementById('resource-lesson');
    if (selector) {
      selector.insertAdjacentHTML('afterbegin', `<option value="${lesson.id}">${escapeHtml(title)}</option>`);
      selector.value = lesson.id;
    }
    btn.disabled = true; // evita criar uma segunda aula com o mesmo formulário
    btn.textContent = 'Aula salva';
    return;
  }

  currentTab = 'cadastradas';
  renderStudentDetail();
}

async function deleteLesson(lessonId){
  if (!await portalConfirm('Excluir esta aula e todos os materiais dela?')) return;
  const { data,error } = await sb.from('lessons').delete().eq('id', lessonId).select('id').single();
  if (error||!data) { portalAlert('Não foi possível excluir.'); return; }
  await PortalYearEnd.flushDeletedFiles();
  await loadLessonsFor(currentStudent.id);
  renderStudentDetail();
}

function resourceRowWithEditHtml(l, r){
  const [cls, label] = ICONS[r.type] || ['ic-pdf','?'];
  return `<div class="resource-row">
    <div class="resource-icon ${cls}">${label}</div>
    <div class="resource-info">
      <div class="name">${escapeHtml(materialDisplayName(r))}</div>
      <div class="desc">${escapeHtml(r.description || '')}</div>
    </div>
    ${isPdfPath(r.file_path) ? `<button class="resource-action" onclick="previewFile('${r.file_path}')">Visualizar</button>` : ''}
    <button type="button" class="resource-action" data-path="${escapeAttr(r.file_path)}" data-filename="${escapeAttr(BulkMaterials.lessonMaterialFilename(l,r,students.find(s=>s.id===l.student_id)?.full_name))}" onclick="downloadLessonResource(this.dataset.path,this.dataset.filename)">Baixar</button>
    <button class="btn-ghost" onclick="toggleEditResource('${r.id}')">Editar</button>
    <button class="resource-action" onclick="deleteResource('${r.id}','${r.file_path}')">Excluir</button>
  </div>
  <div id="resource-edit-${r.id}" class="box" style="display:none;margin:0 0 16px;">
    <div class="row">
      <input id="resource-edit-name-${r.id}" value="${escapeAttr(r.name)}" placeholder="Nome do material">
    </div>
    <div class="row">
      <input id="resource-edit-file-${r.id}" type="file">
    </div>
    <div class="small-note" style="margin-top:0;">Deixe o campo de arquivo em branco para manter o arquivo já enviado — só o nome será atualizado. ${r.file_path.startsWith('turmas/')?'Alterações neste perfil não modificam os materiais dos demais integrantes.':''}</div>
    <div class="row" style="margin-top:10px;">
      <button class="btn-dark-sm" onclick="saveResourceEdit('${r.id}','${r.file_path}','${l.id}')">Salvar alterações</button>
      <button class="btn-ghost" onclick="toggleEditResource('${r.id}')">Cancelar</button>
    </div>
    <div id="resource-edit-feedback-${r.id}" class="feedback"></div>
  </div>`;
}

function toggleEditResource(resourceId){
  const el = document.getElementById(`resource-edit-${resourceId}`);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

async function saveResourceEdit(resourceId, oldFilePath, lessonId){
  const nameInput = document.getElementById(`resource-edit-name-${resourceId}`);
  const fileInput = document.getElementById(`resource-edit-file-${resourceId}`);
  const feedbackEl = document.getElementById(`resource-edit-feedback-${resourceId}`);
  const newName = nameInput.value.trim();

  if (!newName) {
    feedbackEl.className = 'feedback show err';
    feedbackEl.textContent = 'Dê um nome para o material.';
    return;
  }

  const updates = { name: newName };
  const newFile = fileInput.files[0];

  if (newFile) {
    const safeFileName = newFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const newFilePath = `${currentStudent.id}/${lessonId}/${Date.now()}_${safeFileName}`;
    const { error: uploadError } = await sb.storage.from(STORAGE_BUCKET).upload(newFilePath, newFile);
    if (uploadError) {
      feedbackEl.className = 'feedback show err';
      feedbackEl.textContent = 'Não foi possível enviar o novo arquivo.';
      console.error(uploadError);
      return;
    }
    updates.file_path = newFilePath;
  }

  const { data: changed, error } = await sb.from('resources').update(updates).eq('id', resourceId).eq('file_path', oldFilePath).select('id').single();
  if (error) {
    feedbackEl.className = 'feedback show err';
    feedbackEl.textContent = 'Não foi possível salvar as alterações.';
    console.error(error);
    return;
  }

  // Arquivos de turma podem ter vários vínculos. O banco também bloqueia a remoção física enquanto houver referências.
  if (newFile && oldFilePath) await PortalYearEnd.flushDeletedFiles();

  await loadLessonsFor(currentStudent.id);
  renderStudentDetail();
}

async function deleteResource(resourceId, filePath){
 const shared=filePath.startsWith('turmas/');
 if(!await portalConfirm(shared?'Excluir este material somente da aula deste aluno? O material dos demais será preservado.':'Excluir este material?'))return;
 const {data,error}=await sb.from('resources').delete().eq('id',resourceId).eq('file_path',filePath).select('id').single();
 if(error||!data){portalAlert('Não foi possível excluir o vínculo. Atualize a página e tente novamente.');return;}
 await PortalYearEnd.flushDeletedFiles();
 await loadLessonsFor(currentStudent.id);
 renderStudentDetail();
}

function formatDate(isoDate){
  const [y,m,d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function escapeAttr(str){ return escapeHtml(str); }

function renderMaterialExternalLink(raw){
  const url=normalizeMaterialExternalLink(raw);
  return '<div class="resource-row"><div class="resource-icon ic-pdf">Link</div><div class="resource-info" style="min-width:0"><div class="name">Link enviado pelo aluno</div><div class="desc" style="overflow-wrap:anywhere">'+escapeHtml(String(raw))+'</div></div>'+(url?'<a class="resource-action" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">Abrir link</a>':'<span class="small-note">Endereço inválido. Solicite o link completo ao aluno.</span>')+'</div>';
}


async function mountAdminSignatureAchievements(student){
 const holder=document.getElementById('admin-signature-achievements');
 if(!holder||!student)return;
 const test=!!student.is_test_profile;
 const data=await PortalAchievements.load(sb,student.id,{test,classes:crmAchievementCount()});
 if(!holder.isConnected||currentStudent?.id!==student.id)return;
 holder.innerHTML=PortalAchievements.render(data,'pt',{title:false});
 if(test)holder.insertAdjacentHTML('beforeend','<p class="small-note">Perfil de teste: as concessões e conclusões são simuladas nesta aba, sem gravação no banco.</p>');
 const awarded=new Set(data.awards.map(a=>a.badge_id));
 const options=PortalAchievements.catalog.filter(b=>b.metric==='teacher_award'&&!awarded.has(b.id));
 const controls=document.createElement('div');controls.className='signature-achievement-admin';
 controls.innerHTML=`<h4>Conceder conquista especial</h4><p class="small-note">Concessão manual, após avaliar o critério. O aluno recebe a conquista na Home.</p>
 <form id="special-badge-form"><label for="special-badge-id">Conquista</label><select id="special-badge-id" required><option value="">Selecione</option>${options.map(b=>'<option value="'+escapeAttr(b.id)+'">'+escapeHtml(b.name+' — '+b.pt)+'</option>').join('')}</select><button type="submit" class="btn-dark-sm" ${options.length?'':'disabled'}>Conceder conquista</button></form>
 <h4>Registrar exercício interativo concluído</h4><p class="small-note">Registre uma referência única de um exercício efetivamente concluído. A contagem das duas conquistas é automática; não conte downloads nem tentativas incompletas.</p>
 <form id="verified-exercise-form"><label for="verified-exercise-key">Identificador único</label><input id="verified-exercise-key" maxlength="200" required placeholder="Ex.: unidade-1-exercicio-3"><label for="verified-exercise-title">Título</label><input id="verified-exercise-title" maxlength="200" required><button type="submit" class="btn-dark-sm">Registrar conclusão</button></form>
 <p role="status" id="signature-admin-feedback"></p>`;
 holder.append(controls);
 const feedback=controls.querySelector('#signature-admin-feedback');
 const active=()=>holder.isConnected&&currentStudent?.id===student.id&&!!currentStudent.is_test_profile===test;
 const bind=(id,action,confirmText)=>{
  const form=controls.querySelector(id);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!active())return;
   const button=form.querySelector('button');button.disabled=true;
   try{
    if(!await portalConfirm(confirmText)||!active())return;
    await action();
    if(active()){await mountAdminSignatureAchievements(student);const f=document.getElementById('signature-admin-feedback');if(f)f.textContent=test?'Simulação concluída. Nenhum dado real alterado.':'Registro salvo.';}
   }catch(error){if(active())feedback.textContent='Não foi possível salvar. Verifique se o registro já existe e tente novamente.';console.warn(error);}
   finally{button.disabled=false;}
  });
 };
 bind('#special-badge-form',()=>PortalAchievements.grant(sb,student.id,controls.querySelector('#special-badge-id').value,{test}),'Conceder esta conquista especial ao aluno?');
 bind('#verified-exercise-form',()=>PortalAchievements.verifyExercise(sb,student.id,controls.querySelector('#verified-exercise-key').value,controls.querySelector('#verified-exercise-title').value,{test}),'Confirmar que o aluno concluiu este exercício interativo?');
}

function crmStudyTab(){
 const s=currentStudent;
 document.getElementById('tab-content').innerHTML='<section class="box"><h3>Mural de conquistas</h3>'+ (window.PortalAchievements?.modern()?'<div id="admin-signature-achievements" aria-live="polite">Carregando conquistas...</div>':buildAchievementsSection(crmAchievementCount(),{title:''})||'<p class="small-note">Ainda sem conquistas.</p>')+'</section><section class="box"><h3>Status de estudo — Guias de Gramática</h3><div id="grammar-status-box">Carregando...</div></section>'+(typeof crmRetrospectivePanel==='function'?crmRetrospectivePanel(s):'');
 if(window.PortalAchievements?.modern())void mountAdminSignatureAchievements(s);
 renderGrammarStatusBox(s.id);
}
async function crmStudentInboxTab(tab){
 const id=currentStudent.id,el=document.getElementById('tab-content'),questions=tab==='duvidas';
 el.innerHTML='<section class="box"><h3>'+(questions?'Perguntas do aluno':'Textos para correção')+'</h3><p>Carregando...</p></section>';
 const result=await sb.from(questions?'daniel_questions':'text_submissions').select(questions?'id,created_at,answer':'id,created_at,status').eq('student_id',id).order('created_at',{ascending:false});
 if(!el.isConnected||currentStudent?.id!==id||currentTab!==tab)return;
 const rows=result.data||[];
 el.innerHTML='<section class="box"><h3>'+(questions?'Perguntas do aluno':'Textos para correção')+'</h3><p class="small-note">Consulte os envios deste aluno. Use o módulo pedagógico para responder ou corrigir.</p><button class="btn-dark-sm" onclick="'+(questions?'openDanielModule()':'openTextosModule()')+'">Abrir módulo de atendimento</button>'+ (result.error?'<p>Não foi possível carregar os envios.</p>':rows.map(r=>'<div class="resource-row">'+crmIcon(questions?'message':'file')+'<div class="resource-info"><div class="name">'+(questions?(r.answer==null?'Aguardando resposta':'Respondida'):(r.status==='pending'?'Aguardando correção':'Correção pronta'))+'</div><div class="desc">'+escapeHtml(new Date(r.created_at).toLocaleString('pt-BR'))+'</div></div></div>').join('')||'<p class="small-note">Nenhum envio registrado.</p>')+'</section>';
}

async function crmLoadLibraryRows(){
  if(typeof demoLessons!=='undefined')return demoLessons.slice();
  const rows=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await sb.from('lessons').select('id,student_id,group_id,title,topic,lesson_date,archived_year,grammar_content,resources(id,type,name,file_path)').order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;
   rows.push(...(data||[]));if((data||[]).length<500)break;
  }
  return rows;
}
function crmMaterialSearch(studentId=''){
 currentStudent=null;currentView='materiais-busca';renderNav();
 crmRenderMaterialSearch(document.getElementById('main-content'),students,studentId,crmLoadLibraryRows,async row=>{
  if(row.group_id&&row.lesson_date){await tgOpenDate(row.group_id,row.lesson_date);return;}
  await openStudent(row.student_id);
  if(currentStudent?.id!==row.student_id||currentView!=='student')return;
  if(row.lesson_date){switchTab('calendario');ccJump(row.lesson_date);}
 });
}

function crmEditLesson(id){
 const lesson=currentLessons.find(l=>l.id===id&&l.student_id===currentStudent?.id);if(!lesson||lesson.archived_year!=null)return;
 const card=document.getElementById('crm-lesson-'+id);if(!card)return;
 if(card.querySelector('.crm-lesson-edit'))return;
 const form=document.createElement('form');form.className='box crm-lesson-edit';form.style.margin='12px 0';
 form.innerHTML='<h3>Editar aula · '+escapeHtml(lesson.title||'')+'</h3><label>Tópico da aula<input name="topic" value="'+escapeAttr(lesson.topic||'')+'"></label><label>Data da aula<input type="date" name="date" value="'+escapeAttr(lesson.lesson_date||'')+'"></label><div class="row" style="margin-top:10px"><button type="submit" class="btn-dark-sm">Salvar alterações</button><button type="button" class="btn-ghost">Cancelar</button></div><p role="status" class="small-note"></p>';
 card.appendChild(form);form.querySelector('button[type=button]').onclick=()=>form.remove();
 form.addEventListener('submit',async e=>{
  e.preventDefault();const sid=lesson.student_id,date=form.elements.date.value||null,topic=form.elements.topic.value.trim(),status=form.querySelector('[role=status]'),btn=form.querySelector('button[type=submit]');
  if(currentStudent?.id!==sid)return;
  const x=ccData(currentStudent),old=lesson.lesson_date;
  const linked=old&&old!==date&&(x.events[old]?.original||x.events[old]?.rescheduled_from||x.events[old]?.rescheduled_to||Object.values(x.events).some(r=>r.original===old));
  if(linked){status.textContent='Esta data possui vínculo de reposição ou reagendamento no calendário. Desvincule ou ajuste o registro antes de alterar a data, para preservar o histórico.';return;}
  btn.disabled=true;status.textContent='Salvando...';
  try{
   const {data,error}=await sb.from('lessons').update({topic,lesson_date:date}).eq('id',id).eq('student_id',sid).select('id').single();
   if(error||!data)throw error||new Error('Aula não atualizada');
   if(currentStudent?.id!==sid||currentView!=='student')return;
   currentLessons=sortLessonsByDate(currentLessons.map(l=>l.id===id?{...l,topic,lesson_date:date}:l),false);
   if(currentTab==='cadastradas'){renderStudentDetail();document.getElementById('crm-lesson-'+id)?.scrollIntoView({block:'nearest'});}
  }catch(error){console.error(error);status.textContent='Não foi possível salvar as alterações. Tente novamente.';}finally{btn.disabled=false;}
 });
 form.elements.topic.focus();
}

function crmCompletedLocalCount(){
 const checkpoint=PortalYearEnd.checkpointFor({members:[currentStudent]});
 const rows=currentLessons.filter(l=>!checkpoint||(l.lesson_date||l.created_at?.slice(0,10))>=checkpoint.cutoff);
 const dates=new Set(rows.map(l=>l.lesson_date).filter(Boolean));
 return (checkpoint?.completed||0)+rows.filter(l=>!l.calendar_status||l.calendar_status==='done').length+ccManualDoneDates(ccData(currentStudent)).filter(d=>!dates.has(d)&&(!checkpoint||d>=checkpoint.cutoff)).length;
}
function crmAchievementCount(){return Math.max(crmCompletedLocalCount(),PortalYearEnd.checkpointFor({members:[currentStudent]})?.award_floor||0);}

async function crmDiagnostics(){
 currentStudent=null;currentView='diagnostics';renderNav();
 const root=document.getElementById('main-content');
 root.innerHTML=`<div class="topline"><div><h1>Diagnóstico Técnico</h1><div class="sub">Monitoramento automático e verificações sob demanda</div></div></div>
 <section class="box"><h3>Diagnóstico manual</h3><p class="small-note">Verifique a sessão, a conexão com o banco, o armazenamento e os módulos essenciais do painel. Os testes são somente de leitura: não enviam arquivos, não alteram dados e não exibem informações de alunos.</p>
 <button type="button" id="crm-diagnostic-run" class="btn-dark-sm">Realizar diagnóstico manual</button>
 <div id="crm-diagnostic-manual" role="status" aria-live="polite" style="margin-top:12px;"><p class="small-note">Nenhuma verificação manual executada nesta visita.</p></div></section>
 <section class="box"><h3>Monitoramento automático</h3><p>Falhas de execução observadas em sessões autenticadas nos últimos 7 dias. Nenhuma mensagem, texto, endereço ou registro de aluno é exibido.</p><div id="crm-diagnostics-results" aria-live="polite">Consultando...</div></section>`;
 const target=root.querySelector('#crm-diagnostics-results');
 const button=root.querySelector('#crm-diagnostic-run'),manual=root.querySelector('#crm-diagnostic-manual');
 button.onclick=()=>crmRunManualDiagnostics(button,manual,target);
 await crmLoadDiagnosticSummary(target);
}

async function crmLoadDiagnosticSummary(target){
 if(!target?.isConnected)return;
 try{
  const {data,error}=await sb.rpc('portal_diagnostic_summary');
  if(error)throw error;if(!target.isConnected)return;
  target.innerHTML=(data||[]).map(r=>'<div class="resource-row"><div class="resource-info"><strong>'+escapeHtml(r.surface)+'</strong><p>'+escapeHtml(({runtime:'Erro de execução',script_load:'Falha ao carregar script',promise:'Operação interrompida'})[r.kind]||r.kind)+' · '+Number(r.affected_hours)+' sinal(is)</p></div><small>'+escapeHtml(new Date(r.last_seen).toLocaleString('pt-BR'))+'</small></div>').join('')||'<p>Nenhuma falha capturada neste período.</p>';
 }catch(error){if(target.isConnected)target.textContent='Monitoramento indisponível. Verifique a migração e tente novamente.';}
}

// Read-only active checks; do not persist or expose personal data or raw errors.
async function crmManualDiagnosticChecks(client,bucket,modulesReady,timeout=10000){
 const expect=result=>{if(!result||result.error)throw Error('indisponível');return result;};
 const checks=[
  ['Sessão e autenticação',async()=>{const result=expect(await client.auth.getUser());if(!result.data?.user?.id)throw Error('sessão indisponível');}],
  ['Banco de dados',async()=>{for(const table of ['profiles','lessons','resources','grammar_materials','text_submissions'])expect(await client.from(table).select('id',{head:true}).limit(1));}],
  ['Armazenamento de materiais',async()=>{expect(await client.storage.from(bucket).list('',{limit:1}));}],
  ['Serviço de monitoramento',async()=>{expect(await client.rpc('portal_diagnostic_summary'));}],
  ['Módulos essenciais do painel',async()=>{if(!modulesReady())throw Error('módulos indisponíveis');}]
 ];
 return Promise.all(checks.map(async([label,check])=>{
  const start=Date.now();let timer;
  try{
   await Promise.race([Promise.resolve().then(check),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeout);})]);
   return {label,ok:true,ms:Date.now()-start};
  }catch{return {label,ok:false,ms:Date.now()-start};}
  finally{clearTimeout(timer);}
 }));
}
async function crmRunManualDiagnostics(button,target,history){
 if(button.disabled)return;
 button.disabled=true;button.textContent='Verificando…';target.textContent='Realizando verificações de leitura…';
 try{
  const results=await crmManualDiagnosticChecks(sb,STORAGE_BUCKET,()=>[typeof openTextosModule,typeof crmMaterialSearch,typeof openGuias,typeof ccGlobalView,typeof tgOpen,(typeof PortalYearEnd==='undefined'?'undefined':typeof PortalYearEnd.storage)].every(type=>type==='function'));
  if(!target.isConnected)return;
  const passed=results.filter(r=>r.ok).length;
  target.innerHTML='<div class="crm-panel-head"><strong>'+passed+' de '+results.length+' verificações concluídas sem falha</strong><small>'+escapeHtml(new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))+'</small></div>'+results.map(r=>'<div class="resource-row"><div class="resource-info"><div class="name">'+escapeHtml(r.label)+'</div><div class="desc">'+r.ms+' ms</div></div><span class="pill" style="background:var(--'+(r.ok?'sky-soft':'neutral-soft')+');">'+(r.ok?'✓ Operacional':'⚠ Verificar')+'</span></div>').join('')+'<p class="small-note">'+(passed===results.length?'Nenhuma falha detectada nestas verificações.':'Há serviços que precisam de atenção. Repita o teste ou consulte o monitoramento abaixo.')+' O resultado não substitui testes funcionais completos.</p>';
  void crmLoadDiagnosticSummary(history);
 }catch{if(target.isConnected)target.textContent='Não foi possível executar o diagnóstico. Tente novamente.';}
 finally{if(button.isConnected){button.disabled=false;button.textContent='Realizar diagnóstico manual';}}
}

async function adminDownloadStudentMaterials(button){
 const s=currentStudent;
 if(!s||!currentLessonsReady)return;
 const entries=BulkMaterials.lessonEntries(currentLessons,{studentId:s.id,studentName:s.full_name});
 return BulkMaterials.download(button,entries,'Materiais - '+(s.full_name||s.email),{storage:sb.storage.from(STORAGE_BUCKET)});
}

/* Aguardando validação: pendência sempre visível. */
/* Selo Aguardando validação: pendência sempre visível. */
