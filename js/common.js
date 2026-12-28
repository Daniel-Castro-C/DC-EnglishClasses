// Aviso padrão das ações de escrita no modo visitante/demonstrativo.
function guestDemoNotice(){
  const en = typeof getLang==='function' && getLang()==='en';
  return en ? 'This is a demonstration: nothing is sent or saved here. This action is available to enrolled students.'
            : 'Esta é uma demonstração: nada é enviado ou salvo por aqui. Esta ação está disponível para alunos matriculados.';
}
function escapeHtml(str){
  return String(str ?? '').replace(/[&<>"']/g, m => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;'
  }[m]));
}

// Modo Aluno de Teste: usa a própria identidade autenticada do professor.
// Os registros com student_id = ID do professor ficam fora da lista de alunos reais.
// Não usa service_role, não altera o papel do perfil em profiles, nem cria conta Auth.
const TEACHER_TEST_EMAIL = 'teacherdaniel.cas@gmail.com';
const TEACHER_TEST_NAME = 'Perfil de teste';
const TEACHER_TEST_SESSION_KEY = 'dc_teacher_student_test_id';

function isTeacherStudentMode(profile){
  if (!profile || profile.role !== 'admin') return false;
  try { return sessionStorage.getItem(TEACHER_TEST_SESSION_KEY) === profile.id; }
  catch (_) { return false; }
}

function canAccessStudentPortal(profile){
  return !!profile && (profile.role === 'student' || isTeacherStudentMode(profile));
}

function makeTeacherTestProfile(profile){
  if (!profile || profile.role !== 'admin') return null;
  return {
    ...profile,
    role: 'student',
    full_name: TEACHER_TEST_NAME,
    email: TEACHER_TEST_EMAIL,
    avatar_url: null,
    permanent_lesson_link: null,
    lesson_weekday: null,
    lesson_time: null,
    has_seen_onboarding: true,
    is_test_profile: true
  };
}

function studentPortalProfile(profile){
  initStudentMenuVisits(profile, isTeacherStudentMode(profile));
  if (!isTeacherStudentMode(profile)) return profile;
  window.__dcTeacherTestMode = true;
  return makeTeacherTestProfile(profile);
}

function isTestStudentProfile(profile){
  return !!(profile && profile.is_test_profile);
}

function showTestBadgePreview(){
  // Disponível somente após validar o modo de teste da sessão do professor.
  if (!window.__dcTeacherTestMode) return;
  if (typeof previewBadgeCelebration === 'function') {
    previewBadgeCelebration();
  } else {
    window.location.href = 'home.html?preview_badge=1';
  }
}

async function enterStudentTestMode(){
  // Confere o papel no servidor antes de ativar o modo; o estado local não é uma permissão.
  const { data: { user }, error } = await sb.auth.getUser();
  if (error || !user) { window.location.href = 'index.html'; return; }
  const profile = await getMyProfile(user.id);
  if (!profile || profile.role !== 'admin') {
    portalAlert('Apenas professores administradores podem usar o modo de teste.');
    return;
  }
  try {
    sessionStorage.setItem('dc_teacher_test_previous_language', localStorage.getItem('portal_lang') ?? '__unset__');
    sessionStorage.setItem('dc_teacher_test_previous_theme', localStorage.getItem('portal_theme') ?? '__unset__');
    sessionStorage.setItem(TEACHER_TEST_SESSION_KEY, user.id);
  } catch (e) {
    portalAlert('O navegador bloqueou a sessão de testes. Ative o armazenamento da sessão para usar este recurso.');
    return;
  }
  window.location.href = 'home.html';
}

function clearTeacherTestSession(){
  try {
    [['dc_teacher_test_previous_language','portal_lang'],['dc_teacher_test_previous_theme','portal_theme']].forEach(([backup, key]) => {
      const old = sessionStorage.getItem(backup);
      if (old === '__unset__') localStorage.removeItem(key);
      else if (old !== null) localStorage.setItem(key, old);
      sessionStorage.removeItem(backup);
    });
    sessionStorage.removeItem(TEACHER_TEST_SESSION_KEY);
  } catch (_) {}
}

function leaveStudentTestMode(){
  clearTeacherTestSession();
  window.location.href = 'admin.html';
}

// Registra uma ação do aluno no log de atividades (visível só para o professor)
async function logActivity(studentId, action, details){
  try {
    await sb.from('activity_log').insert({ student_id: studentId, action, details: details || null });
  } catch (e) {
    console.error('Erro ao registrar atividade:', e);
  }
}

// ---------- Menu mobile (hambúrguer) ----------
function toggleMobileSidebar(){
  const sidebar = document.querySelector('.sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('mobile-menu-btn');
  if (!sidebar || !backdrop) return;
  sidebar.classList.toggle('open');
  backdrop.classList.toggle('open');
  if (menuBtn) menuBtn.classList.toggle('hide-while-open');
}

function closeMobileSidebar(){
  const sidebar = document.querySelector('.sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('mobile-menu-btn');
  if (!sidebar || !backdrop) return;
  sidebar.classList.remove('open');
  backdrop.classList.remove('open');
  if (menuBtn) menuBtn.classList.remove('hide-while-open');
}

// Fecha o menu automaticamente ao clicar em qualquer item de navegação (no celular)
document.addEventListener('click', (e) => {
  if (window.innerWidth <= 860 && e.target.closest('.nav-item')) {
    closeMobileSidebar();
  }
});

function formatCurrencyBRL(value){
  if (value === null || value === undefined || value === '') return null;
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Verifica se os Guias de Gramática estão liberados para os alunos
async function isGrammarUnlocked(){
  try {
    const { data, error } = await sb.from('app_settings').select('value').eq('key', 'grammar_guides_locked').single();
    if (error || !data) return false;
    return data.value === 'false';
  } catch (e) {
    return false;
  }
}

// ==========================================================
// ---------- Idioma do portal (i18n) — PT / EN ----------
// ==========================================================
const LANG_STORAGE_KEY = 'portal_lang';

const I18N = {
  pt: {
    // chrome / navegação
    lang_choose: 'Escolha o idioma',
    menu_label: 'Menu',
    nav_home: 'Início',
    nav_perfil: 'Perfil',
    nav_aulas: 'Minhas aulas',
    nav_enviar: 'Sugira o tema para sua aula',
    nav_gramatica: 'Guias de Gramática',
    nav_daniel: 'Pergunte ao Daniel',
    area_aluno: 'Portal do aluno',
    painel_aluno: 'Portal do aluno',
    logout: 'Sair',
    whatsapp_support: 'Fale com nossa equipe',
    loading: 'Carregando...',
    cancel_btn: 'Cancelar',

    // home.html
    welcome_greeting: 'Olá, {name}',
    welcome_sub: 'Bem-vindo(a) ao seu portal do aluno',
    card_perfil_desc: 'Sua foto, seu nome, sua senha e o link fixo da sua aula.',
    card_aulas_desc: 'Slides, PDFs, exercícios e relatórios de desempenho de cada aula realizada.',
    card_enviar_desc: 'Quer usar algo específico na próxima aula? Envie aqui pro professor.',
    card_gramatica_desc: 'Materiais de gramática organizados por nível, pra estudar no seu ritmo.',
    card_daniel_desc: 'Tire dúvidas de inglês a qualquer momento, sem esperar a próxima aula.',

    // aluno.js (Minhas aulas)
    search_placeholder: 'Buscar aula...',
    no_lessons_found: 'Nenhuma aula encontrada.',
    prev_page: '← Anterior',
    next_page: 'Próxima →',
    page_of: 'Página {a} de {b}',
    no_lessons_title: 'Ainda não há aulas por aqui',
    no_lessons_sub: 'Assim que seu professor cadastrar sua primeira aula, ela aparece aqui.',
    load_lessons_error: 'Não foi possível carregar suas aulas. Tente recarregar a página.',
    only_you_pill: 'Só você vê esta aula',
    materials_title: 'Materiais e acompanhamento',
    materials_meta: 'Tudo o que foi usado e passado nesta aula',
    loading_materials: 'Carregando materiais...',
    materials_load_error: 'Não foi possível carregar os materiais desta aula.',
    no_materials: 'Nenhum material adicionado a esta aula ainda.',
    download_file: 'Baixar arquivo',
    download_error_alert: 'Não foi possível baixar este arquivo. Tente novamente.',

    // perfil.js
    profile_sub: 'Suas informações, objetivos e preferências de aprendizagem',
    photo_name_title: 'Foto e nome',
    photo_hint: 'Escolha uma foto e ela é enviada automaticamente.',
    full_name_label: 'Nome completo',
    save_name_btn: 'Salvar nome',
    lesson_link_title: 'Link fixo da sua aula',
    lesson_link_meta: 'Este link é definido pelo seu professor e não muda a cada aula.',
    open_lesson_link: 'Abrir link da aula',
    lesson_link_not_set: 'Seu professor ainda não configurou este link.',
    schedule_title: 'Dia e horário fixo',
    change_password_title: 'Alterar senha',
    new_password_label: 'Nova senha',
    new_password_placeholder: 'Mínimo 6 caracteres',
    confirm_password_label: 'Confirmar nova senha',
    confirm_password_placeholder: 'Repita a nova senha',
    save_password_btn: 'Salvar nova senha',
    weekday_1: 'Segunda-feira', weekday_2: 'Terça-feira', weekday_3: 'Quarta-feira',
    weekday_4: 'Quinta-feira', weekday_5: 'Sexta-feira', weekday_6: 'Sábado', weekday_7: 'Domingo',
    uploading_photo: 'Enviando foto...',
    photo_upload_error: 'Não foi possível enviar a foto.',
    photo_save_error: 'Foto enviada, mas não foi possível salvar.',
    photo_updated: 'Foto atualizada!',
    name_empty_error: 'Digite um nome.',
    name_save_error: 'Não foi possível salvar.',
    name_updated: 'Nome atualizado!',
    password_min_length_error: 'A senha precisa ter pelo menos 6 caracteres.',
    password_mismatch_error: 'As senhas não coincidem.',
    password_change_error: 'Não foi possível alterar a senha.',
    password_changed: 'Senha alterada com sucesso!',

    // enviarMaterial.js
    send_material_title: 'Enviar material para uma aula',
    send_material_sub: 'Quer usar algo específico numa próxima aula? Envie aqui e o professor será avisado.',
    new_request_title: 'Novo pedido de material',
    request_date_label: 'Para qual data você quer usar este material?',
    file_label: 'Arquivo (opcional)',
    file_hint: 'Aceita PPT, PDF, Word, imagens, etc.',
    link_label: 'Ou, em vez de um arquivo, um link (opcional)',
    link_placeholder: 'https://... (ex: link de um artigo ou vídeo)',
    material_link_invalid: 'Informe um endereço válido de um site, começando com https:// ou com o domínio.',
    usage_label: 'Como você gostaria de usar esse material?',
    usage_placeholder: 'Conte pra gente como imagina usar esse material na aula — por exemplo: simular uma apresentação, praticar vocabulário, treinar leitura em voz alta, conversar sobre o assunto, tirar dúvidas específicas, etc.',
    notify_btn: 'Avisar ao professor',
    sending: 'Enviando...',
    my_requests_title: 'Meus pedidos de material',
    date_required_error: 'Escolha a data em que quer usar o material.',
    file_or_link_required_error: 'Envie um arquivo ou informe um link.',
    file_upload_error: 'Não foi possível enviar o arquivo. Tente novamente.',
    request_save_error: 'Não foi possível registrar seu pedido. Tente novamente.',
    admin_email_not_found_error: 'Pedido salvo, mas não foi possível encontrar o e-mail do professor para notificar. (Erro: {err})',
    request_email_send_error: 'Pedido salvo, mas não foi possível enviar o e-mail de aviso. (Verifique o console para detalhes)',
    request_sent_success: 'Pedido enviado! O professor foi avisado por e-mail.',
    load_requests_error: 'Não foi possível carregar seus pedidos.',
    no_requests: 'Você ainda não enviou nenhum pedido de material.',
    file_tag: 'Arq',
    link_tag: 'Link',
    for_date: 'Para {date}',
    no_notes: 'Sem observações',
    no_date: '(sem data)',

    // guiasGramatica.js
    grammar_locked_msg: 'Este conteúdo ainda não está disponível. Fique de olho — em breve seu professor libera os materiais por aqui!',
    choose_level_sub: 'Escolha um nível para ver os materiais disponíveis',
    level_basico: 'Básico (A1/A2)',
    level_basico_desc: 'Fundamentos da gramática',
    level_intermediario: 'Intermediário (B1/B2)',
    level_intermediario_desc: 'Aprofundando as estruturas',
    level_avancado: 'Avançado (C1+)',
    level_avancado_desc: 'Nuances e usos mais complexos',
    level_materials_sub: 'Materiais de gramática deste nível',
    back_to_levels: '← Todos os níveis',
    materials_load_error2: 'Não foi possível carregar os materiais.',
    no_materials_level: 'Nenhum material neste nível ainda.',
    watch_video: 'Assistir videoaula',
    download_pt: 'Baixar (Português)',
    download_en: 'Baixar (English)',

    // perguntaAoDaniel.js
    my_questions_label: 'Minhas perguntas',
    new_question_nav: '+ Nova pergunta',
    ask_daniel_intro: 'Você não precisa esperar a próxima aula para tirar uma dúvida de inglês. Pergunte aqui sobre qualquer coisa — algo que você viu e não entendeu, uma palavra que escapou ou uma curiosidade do momento. Este é o seu canal direto com o professor, e suas perguntas e respostas ficam guardadas aqui para você consultar sempre que quiser.',
    new_question_title: 'Nova pergunta',
    subject_label: 'Assunto',
    subject_placeholder: 'Ex: Uso do Present Perfect',
    question_label: 'Sua pergunta',
    question_placeholder: 'Escreva aqui sua dúvida...',
    send_question_btn: 'Enviar pergunta',
    subject_required_error: 'Escreva um assunto para sua pergunta.',
    question_required_error: 'Escreva sua pergunta.',
    question_save_error: 'Não foi possível registrar sua pergunta. Tente novamente.',
    notify_error: 'Pergunta salva, mas não foi possível notificar o professor por e-mail.',
    question_email_send_error: 'Pergunta salva, mas não foi possível enviar o e-mail de aviso.',
    question_sent_success: 'Pergunta enviada! O professor foi avisado por e-mail.',
    sent_on: 'Enviada em {date}',
    your_question_title: 'Sua pergunta',
    daniel_answer_label: 'Resposta do Daniel',
    waiting_answer: 'Aguardando resposta do professor.',
    edit_question_btn: 'Editar pergunta',
    delete_question_btn: 'Excluir pergunta',
    edit_question_title: 'Editar pergunta',
    save_changes_btn: 'Salvar alterações',
    fill_subject_question_error: 'Preencha assunto e pergunta.',
    edit_save_error: 'Não foi possível salvar as alterações.',
    delete_confirm: 'Excluir esta pergunta? Essa ação não pode ser desfeita.',
    delete_error_alert: 'Não foi possível excluir a pergunta.',

    // modo escuro
    theme_toggle_to_dark: 'Modo escuro',
    theme_toggle_to_light: 'Modo claro',

    // mural de conquistas
    achievements_title: 'Mural de conquistas',

    // termo do dia
    word_of_day_title: 'Termo do dia',

    // onboarding (pop-up de boas-vindas)
    onboarding_title: 'Seja bem-vindo(a) à D.C English Classes!',
    onboarding_p1: 'Preparamos um guia rápido para você conhecer todos os cantos do portal — login, materiais de aula, como tirar dúvidas comigo e muito mais.',
    onboarding_p2: 'Baixe e guarde para consultar sempre que precisar.',
    onboarding_download_btn: 'Baixar guia em PDF',
    onboarding_close_btn: 'Já vi, pode fechar',

    // preview de arquivo
    preview_file: 'Visualizar',

    // status de estudo (Guias de Gramática)
    mark_studied: 'Já estudei',
    mark_study_more: 'Estudar mais',

    // busca nos Guias de Gramática (todos os níveis)
    grammar_search_placeholder: 'Buscar em todos os níveis...',
    grammar_search_no_results: 'Nenhum material encontrado.',
    grammar_search_results_label: 'Resultados da busca',

    // filtro por status de estudo
    filter_all: 'Todos',

    // "Enviar dúvida sobre esse conteúdo"
    ask_about_material: 'Enviar dúvida sobre este conteúdo',
    ask_about_prefix: 'Dúvida sobre',
  },
  en: {
    lang_choose: 'Choose the language',
    menu_label: 'Menu',
    nav_home: 'Home',
    nav_perfil: 'Profile',
    nav_aulas: 'My lessons',
    nav_enviar: 'Suggest a topic for your lesson',
    nav_gramatica: 'Grammar Guides',
    nav_daniel: 'Ask Daniel',
    area_aluno: 'Student portal',
    painel_aluno: 'Student portal',
    logout: 'Log out',
    whatsapp_support: 'Chat with the teacher support',
    loading: 'Loading...',
    cancel_btn: 'Cancel',

    welcome_greeting: 'Hi, {name}',
    welcome_sub: 'Welcome to your student portal',
    card_perfil_desc: 'Your photo, name, password, and your fixed lesson link.',
    card_aulas_desc: 'Slides, PDFs, exercises and performance reports from each completed lesson.',
    card_enviar_desc: 'Want to use something specific in your next lesson? Send it here to your teacher.',
    card_gramatica_desc: 'Grammar materials organized by level, so you can study at your own pace.',
    card_daniel_desc: 'Ask English questions anytime, without waiting for your next lesson.',

    search_placeholder: 'Search lesson...',
    no_lessons_found: 'No lesson found.',
    prev_page: '← Previous',
    next_page: 'Next →',
    page_of: 'Page {a} of {b}',
    no_lessons_title: 'No lessons here yet',
    no_lessons_sub: 'As soon as your teacher registers your first lesson, it will show up here.',
    load_lessons_error: 'Couldn\'t load your lessons. Try reloading the page.',
    only_you_pill: 'Only you can see this lesson',
    materials_title: 'Materials and follow-up',
    materials_meta: 'Everything used and covered in this lesson',
    loading_materials: 'Loading materials...',
    materials_load_error: 'Couldn\'t load this lesson\'s materials.',
    no_materials: 'No materials added to this lesson yet.',
    download_file: 'Download file',
    download_error_alert: 'Couldn\'t download this file. Please try again.',

    profile_sub: 'Your information, goals and learning preferences',
    photo_name_title: 'Photo and name',
    photo_hint: 'Choose a photo and it will be uploaded automatically.',
    full_name_label: 'Full name',
    save_name_btn: 'Save name',
    lesson_link_title: 'Your fixed lesson link',
    lesson_link_meta: 'This link is set by your teacher and doesn\'t change every lesson.',
    open_lesson_link: 'Open lesson link',
    lesson_link_not_set: 'Your teacher hasn\'t set up this link yet.',
    schedule_title: 'Fixed day and time',
    change_password_title: 'Change password',
    new_password_label: 'New password',
    new_password_placeholder: 'At least 6 characters',
    confirm_password_label: 'Confirm new password',
    confirm_password_placeholder: 'Repeat the new password',
    save_password_btn: 'Save new password',
    weekday_1: 'Monday', weekday_2: 'Tuesday', weekday_3: 'Wednesday',
    weekday_4: 'Thursday', weekday_5: 'Friday', weekday_6: 'Saturday', weekday_7: 'Sunday',
    uploading_photo: 'Uploading photo...',
    photo_upload_error: 'Couldn\'t upload the photo.',
    photo_save_error: 'Photo uploaded, but couldn\'t be saved.',
    photo_updated: 'Photo updated!',
    name_empty_error: 'Enter a name.',
    name_save_error: 'Couldn\'t save.',
    name_updated: 'Name updated!',
    password_min_length_error: 'Password must be at least 6 characters.',
    password_mismatch_error: 'Passwords don\'t match.',
    password_change_error: 'Couldn\'t change the password.',
    password_changed: 'Password changed successfully!',

    send_material_title: 'Send material for a lesson',
    send_material_sub: 'Want to use something specific in an upcoming lesson? Send it here and your teacher will be notified.',
    new_request_title: 'New material request',
    request_date_label: 'Which date do you want to use this material?',
    file_label: 'File (optional)',
    file_hint: 'Accepts PPT, PDF, Word, images, etc.',
    link_label: 'Or, instead of a file, a link (optional)',
    link_placeholder: 'https://... (e.g. a link to an article or video)',
    material_link_invalid: 'Enter a valid website address, starting with https:// or the domain name.',
    usage_label: 'How would you like to use this material?',
    usage_placeholder: 'Tell us how you imagine using this material in the lesson — for example: simulate a presentation, practice vocabulary, train reading aloud, talk about the topic, clear up specific doubts, etc.',
    notify_btn: 'Notify teacher',
    sending: 'Sending...',
    my_requests_title: 'My material requests',
    date_required_error: 'Choose the date you want to use the material.',
    file_or_link_required_error: 'Send a file or provide a link.',
    file_upload_error: 'Couldn\'t upload the file. Please try again.',
    request_save_error: 'Couldn\'t register your request. Please try again.',
    admin_email_not_found_error: 'Request saved, but we couldn\'t find the teacher\'s email to notify them. (Error: {err})',
    request_email_send_error: 'Request saved, but the notification email couldn\'t be sent. (Check the console for details)',
    request_sent_success: 'Request sent! Your teacher has been notified by email.',
    load_requests_error: 'Couldn\'t load your requests.',
    no_requests: 'You haven\'t sent any material requests yet.',
    file_tag: 'File',
    link_tag: 'Link',
    for_date: 'For {date}',
    no_notes: 'No notes',
    no_date: '(no date)',

    grammar_locked_msg: 'This content isn\'t available yet. Stay tuned — your teacher will unlock the materials here soon!',
    choose_level_sub: 'Choose a level to see the available materials',
    level_basico: 'Basic (A1/A2)',
    level_basico_desc: 'Grammar fundamentals',
    level_intermediario: 'Intermediate (B1/B2)',
    level_intermediario_desc: 'Deepening the structures',
    level_avancado: 'Advanced (C1+)',
    level_avancado_desc: 'Nuances and more complex uses',
    level_materials_sub: 'Grammar materials for this level',
    back_to_levels: '← All levels',
    materials_load_error2: 'Couldn\'t load the materials.',
    no_materials_level: 'No materials in this level yet.',
    watch_video: 'Watch video lesson',
    download_pt: 'Download (Portuguese)',
    download_en: 'Download (English)',

    my_questions_label: 'My questions',
    new_question_nav: '+ New question',
    ask_daniel_intro: 'You don\'t need to wait for your next lesson to clear up an English doubt! Ask here about anything — something you saw and didn\'t understand, something you blanked on, or something that just came to mind. This is your direct channel with me. Your questions and answers stay archived here, so you can check them whenever you want.',
    new_question_title: 'New question',
    subject_label: 'Subject',
    subject_placeholder: 'E.g.: Present Perfect usage',
    question_label: 'Your question',
    question_placeholder: 'Write your question here...',
    send_question_btn: 'Send question',
    subject_required_error: 'Write a subject for your question.',
    question_required_error: 'Write your question.',
    question_save_error: 'Couldn\'t register your question. Please try again.',
    notify_error: 'Question saved, but we couldn\'t notify your teacher by email.',
    question_email_send_error: 'Question saved, but the notification email couldn\'t be sent.',
    question_sent_success: 'Question sent! Your teacher has been notified by email.',
    sent_on: 'Sent on {date}',
    your_question_title: 'Your question',
    daniel_answer_label: 'Daniel\'s answer',
    waiting_answer: 'Waiting for your teacher\'s answer.',
    edit_question_btn: 'Edit question',
    delete_question_btn: 'Delete question',
    edit_question_title: 'Edit question',
    save_changes_btn: 'Save changes',
    fill_subject_question_error: 'Fill in the subject and the question.',
    edit_save_error: 'Couldn\'t save the changes.',
    delete_confirm: 'Delete this question? This action cannot be undone.',
    delete_error_alert: 'Couldn\'t delete the question.',

    theme_toggle_to_dark: 'Dark mode',
    theme_toggle_to_light: 'Light mode',

    achievements_title: 'Achievement wall',

    word_of_day_title: 'Word of the day',

    onboarding_title: 'Welcome to D.C English Classes!',
    onboarding_p1: 'We put together a quick guide so you can get to know every corner of the portal — logging in, lesson materials, how to ask me questions, and more.',
    onboarding_p2: 'Download it and keep it handy whenever you need it.',
    onboarding_download_btn: 'Download the PDF guide',
    onboarding_close_btn: 'Got it, close this',

    preview_file: 'Preview',

    mark_studied: 'I studied this',
    mark_study_more: 'Study more',

    grammar_search_placeholder: 'Search all levels...',
    grammar_search_no_results: 'No material found.',
    grammar_search_results_label: 'Search results',

    // filtro por status de estudo
    filter_all: 'All',

    // "Ask a question about this content"
    ask_about_material: 'Send a question about this content',
    ask_about_prefix: 'Question about',
  }
};

// Retorna o idioma atualmente ativo (cache local no navegador)
function getLang(){
  const lang = localStorage.getItem(LANG_STORAGE_KEY);
  return (lang === 'pt' || lang === 'en') ? lang : 'pt';
}

// Salva o idioma só no cache local deste dispositivo
function setLangLocal(lang){
  localStorage.setItem(LANG_STORAGE_KEY, lang);
}

// Traduz uma chave para o idioma ativo, com suporte a variáveis: t('welcome_greeting', {name:'Ana'})
function t(key, vars){
  const dict = I18N[getLang()] || I18N.pt;
  let str = (dict[key] !== undefined) ? dict[key] : (I18N.pt[key] !== undefined ? I18N.pt[key] : key);
  if (vars) {
    Object.keys(vars).forEach(k => {
      str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
    });
  }
  return str;
}

// No carregamento da página, sincroniza o cache local com o idioma salvo no perfil do aluno
// (o perfil no banco é a fonte de verdade — assim o idioma "segue" o aluno em qualquer aparelho)
async function syncLanguageFromProfile(profile){
  if (!profile || isTestStudentProfile(profile)) return getLang();
  if (profile.preferred_language === 'pt' || profile.preferred_language === 'en') {
    if (profile.preferred_language !== getLang()) setLangLocal(profile.preferred_language);
  } else {
    // Perfil ainda não tem idioma salvo: grava o padrão/local atual no perfil (auto-cura)
    try { await sb.from('profiles').update({ preferred_language: getLang() }).eq('id', profile.id); } catch (e) {}
  }
  return getLang();
}

// Troca o idioma do portal: salva local + no perfil do aluno (persiste pro próximo acesso), e recarrega a página
async function changeLanguage(lang, profileId){
  if (lang === getLang()) return;
  setLangLocal(lang);
  if (profileId && !window.__dcTeacherTestMode) {
    try {
      await sb.from('profiles').update({ preferred_language: lang }).eq('id', profileId);
    } catch (e) {
      console.error('Erro ao salvar idioma no perfil:', e);
    }
  }
  window.location.reload();
}

// Ícones de bandeira em SVG (não usamos mais emoji: no Windows, emoji de bandeira
// não renderiza como imagem e cai para o texto "BR"/"US" dentro de uma caixa).
const FLAG_SVG_BR = `<svg viewBox="0 0 30 21" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="30" height="21" fill="#0C9B4A"/><polygon points="15,3 27,10.5 15,18 3,10.5" fill="#FCDA00"/><circle cx="15" cy="10.5" r="5" fill="#1B4C9C"/></svg>`;
const FLAG_SVG_US = `<svg viewBox="0 0 30 21" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="30" height="21" fill="#fff"/><g fill="#B22234"><rect y="0" width="30" height="1.6"/><rect y="3.2" width="30" height="1.6"/><rect y="6.4" width="30" height="1.6"/><rect y="9.6" width="30" height="1.6"/><rect y="12.8" width="30" height="1.6"/><rect y="16" width="30" height="1.6"/><rect y="19.2" width="30" height="1.6"/></g><rect width="13" height="11.2" fill="#3C3B6E"/></svg>`;

// Constrói o seletor de idioma (bandeiras BR / US) mostrado no topo da barra lateral
function buildLanguageSwitcher(profileId){
  const lang = getLang();
  return `
    <div class="lang-switcher">
      <div class="lang-switcher-label">${t('lang_choose')}</div>
      <div class="lang-switcher-flags">
        <button type="button" class="lang-flag-btn ${lang === 'pt' ? 'active' : ''}" title="Português" aria-label="Português" onclick="changeLanguage('pt', '${profileId}')">${FLAG_SVG_BR}</button>
        <button type="button" class="lang-flag-btn ${lang === 'en' ? 'active' : ''}" title="English" aria-label="English" onclick="changeLanguage('en', '${profileId}')">${FLAG_SVG_US}</button>
      </div>
    </div>
  `;
}

// ==========================================================
// ---------- Modo escuro (tema) ----------
// ==========================================================
const THEME_STORAGE_KEY = 'portal_theme';

// Retorna o tema atualmente ativo (cache local no navegador)
function getTheme(){
  return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
}

function setThemeLocal(theme){
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

// Aplica a classe do tema no <body> (chame de novo sempre que o tema mudar)
function applyTheme(){
  document.body.classList.toggle('dark-mode', getTheme() === 'dark');
}

// No carregamento da página, sincroniza o cache local com o tema salvo no perfil do aluno
// (o perfil no banco é a fonte de verdade — assim o tema "segue" o aluno em qualquer aparelho)
async function syncThemeFromProfile(profile){
  if (!profile || isTestStudentProfile(profile)) { applyTheme(); return getTheme(); }
  if (profile.preferred_theme === 'light' || profile.preferred_theme === 'dark') {
    if (profile.preferred_theme !== getTheme()) setThemeLocal(profile.preferred_theme);
  } else {
    try { await sb.from('profiles').update({ preferred_theme: getTheme() }).eq('id', profile.id); } catch (e) {}
  }
  applyTheme();
  return getTheme();
}

// Alterna o tema do portal: salva local + no perfil do aluno (persiste pro próximo acesso)
async function changeTheme(theme, profileId){
  if (theme === getTheme()) return;
  setThemeLocal(theme);
  applyTheme();
  if (profileId && !window.__dcTeacherTestMode) {
    try { await sb.from('profiles').update({ preferred_theme: theme }).eq('id', profileId); } catch (e) { console.error('Erro ao salvar tema no perfil:', e); }
  }
}

// Clique no botão de tema: inverte o tema atual e redesenha o próprio botão (senão o
// onclick antigo ficaria "preso" apontando sempre pro mesmo tema, exigindo logout/login
// pra funcionar de novo)
async function toggleTheme(profileId){
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  await changeTheme(next, profileId);
  const container = document.getElementById('theme-toggle-container');
  if (container) container.innerHTML = buildThemeToggle(profileId);
}

// Constrói o botão de alternância de tema (sol/lua) mostrado na barra lateral
function buildThemeToggle(profileId){
  const isDark = getTheme() === 'dark';
  const label = isDark ? t('theme_toggle_to_light') : t('theme_toggle_to_dark');
  const icon = isDark
    ? `<svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M20 14.5A8.5 8.5 0 1110 3.2a7 7 0 0010 11.3z" fill="currentColor"/></svg>`
    : `<svg viewBox="0 0 24 24" width="15" height="15" fill="none"><circle cx="12" cy="12" r="5" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 1.5v3M12 19.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1.5 12h3M19.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></g></svg>`;
  return `
    <button type="button" class="theme-toggle-btn" onclick="toggleTheme('${profileId}')">
      ${icon}<span>${label}</span>
    </button>
  `;
}

// ==========================================================
// ---------- Mural de conquistas (badges por marco de aulas) ----------
// ==========================================================
const BADGE_MILESTONES = [
  { threshold: 10,  file: 'badges/badge-10.png',  alt: '10 classes badge' },
  { threshold: 30,  file: 'badges/badge-30.png',  alt: '30 classes badge' },
  { threshold: 50,  file: 'badges/badge-50.png',  alt: '50 classes badge' },
  { threshold: 100, file: 'badges/badge-100.png', alt: '100 classes badge' },
  { threshold: 150, file: 'badges/badge-150.png', alt: '150 classes badge' },
  { threshold: 200, file: 'badges/badge-200.png', alt: '200 classes badge' },
];

// Monta o HTML do mural de conquistas a partir da quantidade de aulas do aluno.
// Emblemas já conquistados aparecem coloridos (o mais recente, maior); só o PRÓXIMO
// emblema ainda não conquistado aparece, em cinza (sem número de progresso).
// title: permite sobrescrever o texto do título (usado no painel do professor, que fica só em PT).
function buildAchievementsSection(lessonCount, opts){
  opts = opts || {};
  const count = Number(lessonCount) || 0;
  const earned = BADGE_MILESTONES.filter(m => count >= m.threshold);
  const next = BADGE_MILESTONES[earned.length] || null;
  const title = opts.title !== undefined ? opts.title : t('achievements_title');

  if (earned.length === 0 && !next) return '';

  let icons = '';
  earned.forEach((m, i) => {
    const isCurrent = i === earned.length - 1;
    icons += `<img class="badge-icon ${isCurrent ? 'badge-current' : ''}" src="${m.file}" alt="${m.alt}">`;
  });
  // Barra apenas visual: progresso entre a última badge conquistada e a próxima.
  const previousThreshold = earned.length ? earned[earned.length - 1].threshold : 0;
  const nextThreshold = next ? next.threshold : previousThreshold;
  const progress = next
    ? Math.max(0, Math.min(100, Math.round(100 * (count - previousThreshold) / (nextThreshold - previousThreshold))))
    : 100;

  const progressMarkup = `
    <div class="achievement-progress" role="progressbar"
         aria-label="${next ? 'Progresso para a próxima conquista' : 'Todas as conquistas alcançadas'}"
         aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}">
      <div class="achievement-progress-fill" style="width:${progress}%"></div>
    </div>`;
  // O progresso pertence visualmente à badge seguinte; largura da barra = largura da badge.
  const nextBadge = next
    ? `<div class="achievement-next"><img class="badge-icon badge-locked" src="${next.file}" alt="${next.alt}">${progressMarkup}</div>`
    : `<div class="achievement-next">${progressMarkup}</div>`;

  return `
    <div class="achievements-wall">
      ${title ? `<div class="achievements-wall-title">${title}</div>` : ''}
      <div class="achievements-row">${icons}${nextBadge}</div>
    </div>
  `;
}

// Mostra uma conquista apenas uma vez por aluno e por navegador.
// Os marcos são os mesmos usados pelo mural: nunca geramos badges extras.
// Marcar somente ao dispensar o diálogo evita perder o aviso após um reload.
const BADGE_CELEBRATION_STORAGE_PREFIX = 'dc_badge_celebrated_v1_';

function getBadgeToCelebrate(studentId, lessonCount){
  if (!studentId) return null;
  const earned = BADGE_MILESTONES.filter(item => Number(lessonCount) >= item.threshold);
  if (!earned.length) return null;
  let lastSeen = 0;
  try {
    const stored = Number(localStorage.getItem(BADGE_CELEBRATION_STORAGE_PREFIX + studentId));
    if (Number.isFinite(stored) && stored >= 0) lastSeen = stored;
  } catch (_) { /* Sem storage: o aviso ainda pode ser mostrado. */ }
  // Se vários marcos forem alcançados entre acessos, celebrar apenas o mais recente.
  return [...earned].reverse().find(item => item.threshold > lastSeen) || null;
}

function recordBadgeCelebration(studentId, threshold){
  if (!studentId || !BADGE_MILESTONES.some(item => item.threshold === threshold)) return;
  try {
    const key = BADGE_CELEBRATION_STORAGE_PREFIX + studentId;
    const previous = Number(localStorage.getItem(key)) || 0;
    localStorage.setItem(key, String(Math.max(previous, threshold)));
  } catch (_) { /* Falha de armazenamento não impede fechar o pop-up. */ }
}

// ==========================================================
// ---------- Termo do dia ----------
// ==========================================================
// Dia 1 do ciclo de 365 termos = 2026-09-25. Depois do dia 365, volta pro dia 1 (ciclo eterno).
const WORD_OF_DAY_EPOCH_UTC = Date.UTC(2026, 8, 25); // mês 0-indexado: 8 = setembro

async function getTodayWordOfDay(){
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((todayUTC - WORD_OF_DAY_EPOCH_UTC) / 86400000);
  const dayIndex = ((diffDays % 365) + 365) % 365 + 1;
  try {
    const { data, error } = await sb.from('word_of_day').select('*').eq('day_index', dayIndex).single();
    if (error || !data) return null;
    return data;
  } catch (e) {
    return null;
  }
}

// O termo, a definição e a frase de exemplo NUNCA são traduzidos (ficam sempre em inglês,
// mesmo com o portal em português) — só o título do card segue o idioma escolhido.
function buildWordOfDayCard(entry){
  if (!entry) return '';
  // Abre recolhido: o aluno expande para ver definição e exemplo.
  return `
    <details class="word-of-day-card">
      <div class="word-of-day-circle"></div>
      <summary class="word-of-day-summary">
        <span class="word-of-day-label">${t('word_of_day_title')}</span>
        <span class="word-of-day-term">${escapeHtml(entry.term)}</span>
        <span class="word-of-day-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div class="word-of-day-definition">${escapeHtml(entry.definition)}</div>
      <div class="word-of-day-example">&ldquo;${escapeHtml(entry.example)}&rdquo;</div>
    </details>
  `;
}

// Traduz os elementos estáticos do "chrome" comum a todas as páginas do aluno (marcados com data-i18n)
function translateStaticChrome(){
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  document.documentElement.lang = (getLang() === 'en') ? 'en-US' : 'pt-BR';
  window.PortalBrand?.renderShortcut?.();
}

// Formata uma data ISO (YYYY-MM-DD ou timestamp) no idioma ativo
function formatDateLocalized(dateObjOrIso){
  const d = (dateObjOrIso instanceof Date) ? dateObjOrIso : new Date(dateObjOrIso);
  return d.toLocaleDateString(getLang() === 'en' ? 'en-US' : 'pt-BR');
}

// Ícone de sino (SVG) usado para indicar notificações não lidas de um módulo
const NOTIF_BELL_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" style="flex-shrink:0;" aria-hidden="true"><path d="M12 3a5 5 0 00-5 5v3.5c0 .6-.2 1.2-.6 1.7L5 15h14l-1.4-1.8c-.4-.5-.6-1.1-.6-1.7V8a5 5 0 00-5-5z" fill="#C98A2E"/><path d="M9.5 17.5a2.5 2.5 0 005 0" stroke="#C98A2E" stroke-width="1.4" stroke-linecap="round"/></svg>`;

// Constrói o menu principal (topo da barra lateral) usado em todas as páginas do aluno
// Ícones de navegação compartilhados entre aluno e professor (sem bibliotecas externas).
const PORTAL_NAV_PATHS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  aulas: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  gramatica: '<path d="M12 6c-2.5-1.4-5.2-1.7-9-1v13c3.2-.6 6.2-.4 9 1 2.8-1.4 5.8-1.6 9-1V5c-3.8-.7-6.5-.4-9 1zM12 6v13"/>',
  daniel: '<path d="M20 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 20l1-4.3A8.5 8.5 0 1 1 20 11.5z"/><path d="M8.5 11.5h7"/>',
  enviar: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  recursos: '<path d="m12 2 2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1z"/>',
  comunicados: '<path d="M3 11v3a2 2 0 0 0 2 2h2l2 5 9 3V6L7 9H5a2 2 0 0 0-2 2z"/>',
  assuntos: '<path d="M9 18h6M10 22h4M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7"/>',
  alunos: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.5a4 4 0 0 1 0 7.8M22 21v-2a4 4 0 0 0-3-3.9"/><circle cx="9" cy="7" r="4"/>'
};
function portalNavIcon(name){
  const paths = PORTAL_NAV_PATHS[name] || PORTAL_NAV_PATHS.home;
  return '<span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg></span>';
}

// First visits belong to the authenticated student, not to a browser or language.
const STUDENT_MENU_KEYS = ['home','perfil','aulas','assuntos','gramatica','daniel','recursos:vocab','recursos:texto'];
let studentMenuVisits = null;
function initStudentMenuVisits(profile,testMode=false){
  studentMenuVisits=null;
  if(window.__dcGuestDemo || !profile?.id || (!testMode && profile.role!=='student'))return;
  const state={id:profile.id,testMode,seen:new Set(),ready:testMode};
  if(testMode){
    try{for(const key of JSON.parse(sessionStorage.getItem('dc-test-menu-visits:'+profile.id)||'[]'))if(STUDENT_MENU_KEYS.includes(key))state.seen.add(key);}catch(_){}
  }else if(profile.lesson_topics_seen_at)state.seen.add('assuntos');
  studentMenuVisits=state;
}
function studentMenuRoute(counts){
  const page=(window.location?.pathname||'').split('/').pop().replace(/\.html$/i,'');
  if(page==='recursos'){
    const params=new URLSearchParams(window.location.search||'');
    return 'recursos:'+((params.get('s')==='texto'||(!params.get('s')&&counts.recursos))?'texto':'vocab');
  }
  return {home:'home',perfil:'perfil',aluno:'aulas',assuntos:'assuntos','enviar-material':'assuntos','guias-gramatica':'gramatica','pergunte-ao-daniel':'daniel'}[page]||null;
}
async function recordStudentMenuVisit(key){
  const state=studentMenuVisits;
  if(!state||window.__dcGuestDemo||!STUDENT_MENU_KEYS.includes(key)||state.seen.has(key))return;
  if(state.testMode){
    state.seen.add(key);
    try{sessionStorage.setItem('dc-test-menu-visits:'+state.id,JSON.stringify([...state.seen]));}catch(_){}
    return;
  }
  try{
    const {error}=await sb.from('student_menu_visits').upsert({student_id:state.id,menu_key:key},{onConflict:'student_id,menu_key',ignoreDuplicates:true});
    if(error)throw error;
    state.seen.add(key);
  }catch(error){console.warn('First menu visit not saved',error);}
}
async function syncStudentMenuVisits(studentId,counts){
  const state=studentMenuVisits;
  if(!state||state.id!==studentId||window.__dcGuestDemo)return;
  if(!state.testMode){
    try{
      const {data,error}=await sb.from('student_menu_visits').select('menu_key').eq('student_id',studentId);
      if(error)throw error;
      for(const row of data||[])if(STUDENT_MENU_KEYS.includes(row.menu_key))state.seen.add(row.menu_key);
      state.ready=true;
    }catch(error){console.warn('First menu visits unavailable',error);}
  }
  await recordStudentMenuVisit(studentMenuRoute(counts));
}
function studentMenuIsNew(key,active=false){
  if(active||window.__dcGuestDemo)return false;
  if(!studentMenuVisits)return key==='assuntos'&&!window.__dcLessonTopicsSeen;
  if(!studentMenuVisits.ready)return key==='assuntos'&&!studentMenuVisits.seen.has(key)&&!window.__dcLessonTopicsSeen;
  return !studentMenuVisits.seen.has(key);
}
function studentMenuNewBadge(show){
  if(!show)return '';
  return '<span class="nav-new-badge" style="display:inline-flex;align-items:center;flex:0 0 auto;padding:3px 5px;border-radius:5px;background:var(--amber,#C98A2E);color:var(--ink,#16213E);font-size:9px;font-weight:700;line-height:1.2;white-space:nowrap;margin-left:4px" title="'+(getLang()==='en'?'Not yet visited':'Ainda não acessado')+'">'+(getLang()==='en'?'NEW':'NOVO')+'</span>';
}

// Perfil é a segunda opção; Recursos contém submenus nativos (sem abas).
// options.resourceSection só define qual submenu está selecionado na página de Recursos.
function buildStudentTopNav(activeKey, showGrammarGuides, notifCounts, options){
  notifCounts = notifCounts || {};
  options = options || {};
  const items = [
    { key:'home', label:t('nav_home'), href:'home.html' },
    { key:'perfil', label:t('nav_perfil'), href:'perfil.html' },
    { key:'aulas', label:t('nav_aulas'), href:'aluno.html' },
    { key:'assuntos', label:t('nav_enviar'), href:'assuntos.html' }
  ];
  if (showGrammarGuides) items.push({ key:'gramatica', label:t('nav_gramatica'), href:'guias-gramatica.html' });
  items.push(
    { key:'daniel', label:t('nav_daniel'), href:'pergunte-ao-daniel.html' }
  );
  let html = '<div class="nav-label">' + t('menu_label') + '</div>' + studentNotificationCenter(notifCounts.center||{});
  items.forEach(it => {
    const active = it.key === activeKey;
    const newBadge = studentMenuNewBadge(studentMenuIsNew(it.key,active));
    html += '<a class="nav-item' + (active ? ' active' : '') + '" href="' + it.href + '"' + (active ? ' aria-current="page"' : '') + '>' + portalNavIcon(it.key) + '<span class="nav-item-label">' + escapeHtml(it.label) + '</span>' + newBadge + (notifCounts[it.key] ? NOTIF_BELL_SVG : '') + '</a>';
  });

  const resourcesActive = activeKey === 'recursos';
  const section = options.resourceSection === 'texto' ? 'texto' : 'vocab';
  // Resource sections can also change without a full page load.
  const vocabNew=studentMenuIsNew('recursos:vocab',resourcesActive&&section==='vocab');
  const textoNew=studentMenuIsNew('recursos:texto',resourcesActive&&section==='texto');
  if(resourcesActive)void recordStudentMenuVisit('recursos:'+section);
  html += '<details class="nav-resource-group"' + (resourcesActive ? ' open' : '') + '>' +
    '<summary class="nav-item nav-resource-trigger' + (resourcesActive ? ' active' : '') + '">' +
    portalNavIcon('recursos') + '<span class="nav-item-label">' + escapeHtml(t('nav_recursos')) + '</span>' + studentMenuNewBadge(vocabNew||textoNew) +
    (notifCounts.recursos ? NOTIF_BELL_SVG : '') +
    '<span class="nav-resource-chevron" aria-hidden="true">⌄</span></summary>' +
    '<div class="nav-resource-children">' +
    '<a class="nav-subitem' + (resourcesActive && section === 'vocab' ? ' active' : '') + '" href="recursos.html?s=vocab"' + (resourcesActive && section === 'vocab' ? ' aria-current="page"' : '') + '>' + escapeHtml(t('recursos_vocab')) + studentMenuNewBadge(vocabNew) + '</a>' +
    '<a class="nav-subitem' + (resourcesActive && section === 'texto' ? ' active' : '') + '" href="recursos.html?s=texto"' + (resourcesActive && section === 'texto' ? ' aria-current="page"' : '') + '>' + escapeHtml(t('recursos_texto')) + studentMenuNewBadge(textoNew) + '</a>' +
    '</div></details>';

  if (window.__dcTeacherTestMode) {
    html = '<div class="student-test-menu">' +
      '<div class="student-test-label"><span class="student-test-dot"></span> Modo Aluno de Teste</div>' +
      '<button type="button" class="student-test-badge-preview" onclick="showTestBadgePreview()">✦ Simular conquista</button>' +
      '<button type="button" class="student-test-exit" onclick="leaveStudentTestMode()">← Voltar ao painel do professor</button>' +
      '</div>' + html;
  }
  return html;
}

// ==========================================================
// ---------- Notificações dentro do portal ----------
// ==========================================================
function studentNotificationCenter(counts){
  const en=getLang()==='en',types=[
    ['materials',en?'New materials':'Novos materiais','aluno.html'],
    ['reports',en?'New performance report':'Novo relatório de desempenho','aluno.html'],
    ['questions',en?'Answer from Daniel':'Resposta no Pergunte ao Daniel','pergunte-ao-daniel.html'],
    ['writing',en?'Corrected text':'Texto corrigido','recursos.html?s=texto']
  ];
  const total=types.reduce((n,[key])=>n+(Number(counts[key])||0),0);
  return '<details class="student-notification-center"><summary>'+NOTIF_BELL_SVG+'<span>'+(en?'Notifications':'Notificações')+'</span>'+(total?'<b class="student-notification-count">'+total+'</b>':'')+'</summary><div class="student-notification-list">'+(total?types.filter(([key])=>counts[key]).map(([key,label,url])=>'<a href="'+url+'">'+escapeHtml(label)+' <b>'+Number(counts[key])+'</b></a>').join(''):'<p>'+(en?'No new notifications. Notices about answered questions, corrected texts and new materials will appear here.':'Nenhuma nova notificação. Avisos de perguntas respondidas, textos corrigidos e novos materiais aparecem aqui.')+'</p>')+'</div></details>';
}
// Retorna um objeto tipo {aulas: 2, daniel: 1, recursos: 1} com a quantidade de notificações
// não lidas por módulo (chaves batem com as usadas em buildStudentTopNav)
async function getNotificationCounts(studentId){
  const counts = {center:{}};
  try {
    const { data } = await sb.from('notifications').select('type').eq('student_id', studentId).eq('read', false);
    (data || []).forEach(n => {
      const category={new_lesson:'materials',new_material:'materials',new_report:'reports',daniel_answered:'questions',text_corrected:'writing'}[n.type];
      const key = ['materials','reports'].includes(category) ? 'aulas' : category === 'questions' ? 'daniel' : category === 'writing' ? 'recursos' : null;
      if (key) {counts[key] = (counts[key] || 0) + 1;counts.center[category]=(counts.center[category]||0)+1;}
    });
  } catch (e) { console.error('Erro ao buscar notificações:', e); }
  await syncStudentMenuVisits(studentId,counts);
  return counts;
}

// Marca como lidas todas as notificações de um tipo (chamado quando o aluno visita a página correspondente)
async function markNotificationsRead(studentId, type){
  try { await sb.from('notifications').update({ read: true }).eq('student_id', studentId).eq('type', type).eq('read', false); } catch (e) {}
}

// ==========================================================
// ---------- Preview de PDF antes de baixar ----------
// ==========================================================
// Ordena aulas pela data da aula (lesson_date) — não pela data de cadastro (created_at).
// Quando a aula não tem data preenchida, usa a data de cadastro como reserva, só pra ela
// não sumir da lista. Assim a ordem reflete a sequência real das aulas, mesmo que você
// tenha cadastrado uma aula antiga depois de aulas mais novas por engano.
function sortLessonsByDate(lessons, ascending){
  return [...lessons].sort((a, b) => {
    const da = a.lesson_date || a.created_at;
    const db = b.lesson_date || b.created_at;
    if (da < db) return ascending ? -1 : 1;
    if (da > db) return ascending ? 1 : -1;
    return 0;
  });
}

function isPdfPath(path){
  return /\.pdf$/i.test(path || '');
}

// Abre o arquivo numa nova aba (signed URL sem forçar download, diferente do botão "Baixar")
async function previewFile(filePath){
  try {
    const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(filePath, 60 * 10);
    if (error || !data) { portalAlert(t('download_error_alert')); return; }
    window.open(data.signedUrl, '_blank');
  } catch (e) {
    portalAlert(t('download_error_alert'));
  }
}
   document.write('<script src="js/recursos-module.js"><\/script>');

/* Textos da home modernizada; o idioma escolhido continua sendo respeitado. */
Object.assign(I18N.pt, {
  dashboard_eyebrow:'SEU ESPAÇO DE APRENDIZAGEM',
  dashboard_intro:'Seu inglês continua evoluindo. Escolha por onde começar hoje.',
  dashboard_continue:'CONTINUE APRENDENDO',
  dashboard_hero_title:'Suas aulas, em um só lugar.',
  dashboard_hero_desc:'Revise slides, exercícios e relatórios de desempenho no seu ritmo.',
  dashboard_hero_action:'Ver minhas aulas',
  dashboard_explore:'Explorar',
  dashboard_recent_title:'Materiais recentes',
  dashboard_recent_empty:'Os materiais das suas aulas aparecerão aqui.',
  dashboard_recent_error:'Não foi possível consultar os materiais recentes.',
  dashboard_quick_title:'Acesso rápido',
  dashboard_profile_short:I18N.pt.nav_perfil,
  dashboard_send_short:I18N.pt.nav_enviar,
  dashboard_lessons_summary:'aulas disponíveis',
  dashboard_lessons_summary_one:'aula disponível',
  dashboard_grammar_title:I18N.pt.nav_gramatica,
  dashboard_ask_title:I18N.pt.nav_daniel
});
Object.assign(I18N.en, {
  dashboard_eyebrow:'YOUR LEARNING SPACE',
  dashboard_intro:'Your English keeps improving. Choose where to start today.',
  dashboard_continue:'KEEP LEARNING',
  dashboard_hero_title:'All your lessons, in one place.',
  dashboard_hero_desc:'Review slides, exercises and performance reports at your own pace.',
  dashboard_hero_action:'View my lessons',
  dashboard_explore:'Explore',
  dashboard_recent_title:'Recent materials',
  dashboard_recent_empty:'Materials from your lessons will appear here.',
  dashboard_recent_error:'Could not load recent materials.',
  dashboard_quick_title:'Quick access',
  dashboard_profile_short:I18N.en.nav_perfil,
  dashboard_send_short:I18N.en.nav_enviar,
  dashboard_lessons_summary:'available lessons',
  dashboard_lessons_summary_one:'available lesson',
  dashboard_grammar_title:I18N.en.nav_gramatica,
  dashboard_ask_title:I18N.en.nav_daniel
});


/* Títulos e estados das páginas internas; preserva a alternância PT/EN. */
Object.assign(I18N.pt, {
  nav_recursos:'Recursos',
  recursos_texto:'Aprimorando a Escrita',
  recursos_vocab:'Expandindo seu vocabulário',
  recursos_vocab_sub:'Palavras que você ainda não costuma usar — transforme vocabulário em prática.',
  recursos_count:'{n} palavras',
  recursos_count_one:'1 palavra',
  recursos_empty:'Nenhuma palavra para revisar por enquanto. As palavras chegam aqui a partir do Termo do dia: quando você marcar “Ainda não uso esta palavra”, ela aparece nesta lista para você praticar.',
  recursos_load_error:'Não foi possível carregar suas palavras.',
  word_use:'Já uso esta palavra',
  word_not_use:'Ainda não uso esta palavra',
  word_save_error:'Não foi possível salvar. Tente novamente.',
  lessons_overview_kicker:'SUA BIBLIOTECA DE ESTUDOS',
  lessons_overview_title:'Minhas aulas',
  lessons_overview_sub:'Revisite suas aulas, encontre materiais e continue aprendendo no seu ritmo.',
  lessons_counter:'aulas registradas',
  lessons_counter_one:'aula registrada',
  lessons_materials_counter:'materiais',
  lessons_materials_counter_one:'material',
  lessons_no_materials:'Nenhum material nesta aula ainda.',
  lessons_open_material:'Abrir opções de {type}: {name}',
  lessons_preview:'Visualizar',
  lessons_download:'Baixar',
  bulk_download:'Baixar todos os materiais',
  lessons_type_ppt:'Slides',
  lessons_type_pdf:'PDF',
  lessons_type_ex:'Exercícios',
  lessons_type_file:'Arquivo',
  lessons_type_rep:'Relatório de desempenho',
  questions_kicker:'SEU CANAL COM O PROFESSOR',
  questions_intro_title:'Um espaço para aprender sem medo de perguntar',
  questions_intro_desc:'Envie suas dúvidas sobre inglês e consulte as respostas sempre que quiser.',
  questions_history_title:'Histórico de perguntas',
  questions_history_empty:'Você ainda não enviou perguntas. Que tal começar agora? Por exemplo: “Qual é a diferença entre much e many?” Envie sua dúvida no formulário ao lado — a resposta do professor aparece aqui, neste histórico.',
  questions_answered_status:'Respondida',
  questions_pending_status:'Aguardando resposta',
  send_kicker:'PARTICIPE DA SUA PRÓXIMA AULA',
  profile_kicker:'SUAS INFORMAÇÕES',
  profile_personal_heading:'Informações pessoais',
  profile_class_heading:'Informações da aula',
  profile_security_heading:'Segurança da conta',
  resources_kicker:'FERRAMENTAS DE APRENDIZAGEM',
  writing_steps:'Como funciona',
  writing_step_1:'Escreva seu texto',
  writing_step_2:'Envie para correção',
  writing_step_3:'Receba a correção'
});
Object.assign(I18N.en, {
  nav_recursos:'Resources',
  recursos_texto:'Improving Your Writing',
  recursos_vocab:'Expanding your vocabulary',
  recursos_vocab_sub:'Words you do not use yet — turn new vocabulary into practice.',
  recursos_count:'{n} words',
  recursos_count_one:'1 word',
  recursos_empty:'No words to review right now. Words arrive here from the Term of the Day: when you mark “I don\'t use this word yet”, it appears in this list for you to practice.',
  recursos_load_error:'Could not load your vocabulary.',
  word_use:'I already use this word',
  word_not_use:"I don't use this word yet",
  word_save_error:'Could not save. Please try again.',
  lessons_overview_kicker:'YOUR LEARNING LIBRARY',
  lessons_overview_title:'My lessons',
  lessons_overview_sub:'Revisit lessons, find materials, and keep learning at your pace.',
  lessons_counter:'recorded lessons',
  lessons_counter_one:'recorded lesson',
  lessons_materials_counter:'materials',
  lessons_materials_counter_one:'material',
  lessons_no_materials:'No materials have been added to this lesson.',
  lessons_open_material:'Open options for {type}: {name}',
  lessons_preview:'Preview',
  lessons_download:'Download',
  bulk_download:'Download all materials',
  lessons_type_ppt:'Slides',
  lessons_type_pdf:'PDF',
  lessons_type_ex:'Exercises',
  lessons_type_file:'File',
  lessons_type_rep:'Performance report',
  questions_kicker:'YOUR DIRECT LINE TO THE TEACHER',
  questions_intro_title:'A space to learn without being afraid to ask',
  questions_intro_desc:'Ask English questions and revisit the answers whenever you want.',
  questions_history_title:'Question history',
  questions_history_empty:'You have not sent any questions yet. How about starting now? For example: “What is the difference between much and many?” Send your question using the form — your teacher\'s answer will appear here, in this history.',
  questions_answered_status:'Answered',
  questions_pending_status:'Waiting for answer',
  send_kicker:'HELP SHAPE YOUR NEXT LESSON',
  profile_kicker:'YOUR INFORMATION',
  profile_personal_heading:'Personal information',
  profile_class_heading:'Lesson information',
  profile_security_heading:'Account security',
  resources_kicker:'LEARNING TOOLS',
  writing_steps:'How it works',
  writing_step_1:'Write your text',
  writing_step_2:'Send for correction',
  writing_step_3:'Get your correction'
});


// Textos do pop-up de conquista: seguem o idioma escolhido pelo aluno.
Object.assign(I18N.pt, {
  badge_celebration_kicker: 'NOVA CONQUISTA',
  badge_celebration_title: 'Você conseguiu!',
  badge_celebration_milestone: '{n} aulas',
  badge_celebration_message: 'Cada aula é mais um passo na sua evolução. Continue assim!',
  badge_celebration_button: 'Continuar aprendendo',
  badge_celebration_close: 'Fechar celebração',
  badge_celebration_preview: 'Simular conquista'
});
Object.assign(I18N.en, {
  badge_celebration_kicker: 'ACHIEVEMENT UNLOCKED',
  badge_celebration_title: 'You did it!',
  badge_celebration_milestone: '{n} lessons',
  badge_celebration_message: 'Every lesson brings you closer to your goals. Keep going!',
  badge_celebration_button: 'Keep learning',
  badge_celebration_close: 'Close celebration',
  badge_celebration_preview: 'Preview achievement'
});

/* Material requests accept external web URLs only. Legacy links without a
   scheme are normalized at display time; never resolve against the portal. */
function normalizeMaterialExternalLink(value){
  const raw=String(value??'').trim();
  if(!raw || /[\s\u0000-\u001f\u007f]/u.test(raw)) return null;
  let candidate=raw;
  if(raw.startsWith('//')) candidate='https:'+raw;
  else if(!/^https?:\/\//i.test(raw)){
    if(!/^[\p{L}\p{N}](?:[\p{L}\p{N}.-]*\.)[\p{L}]{2,}(?::\d+)?(?:[/?#]|$)/u.test(raw)) return null;
    candidate='https://'+raw;
  }
  try{
    const url=new URL(candidate);
    if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password) return null;
    return url.href;
  }catch(e){return null;}
}

// Material labels shared by the student portal and the teacher dashboard.
function materialTypeLabel(type, lang = getLang()){
  const dict = I18N[lang] || I18N.pt;
  const key = 'lessons_type_' + type;
  return Object.hasOwn(dict, key) ? dict[key] : dict.lessons_type_file;
}

// Preserve saved names and file paths; normalize legacy report labels only for display.
function materialDisplayName(resource){
  const name = String(resource.name || '');
  return resource.type === 'rep'
    ? name.replace(/relatório de performance/gi, 'Relatório de desempenho')
    : name;
}
