let myProfile = null;
let academicProfile={},learningProfile={},learningAvailable=true;
const profileCopy=()=>getLang()==='en'?{
 since:'Student since',level:'Current level',format:'Class format',unset:'Not yet defined',learning:'My Learning Profile',intro:'Share your goals and interests with your teacher.',goal:'Main goal',interests:'Areas of interest',priorities:'Learning priorities',save:'Save learning profile',saved:'Learning profile saved.',error:'Could not save your learning profile. Try again.',unavailable:'Learning profile temporarily unavailable.',individual:'Individual',pair:'Pair',group:'Group',mixed:'Mixed',testSaved:'Simulation only — your real account was not changed.',classPreview:'Class link preview',visitor:'Editing is unavailable in visitor mode.'
}:{
 since:'Aluno desde',level:'Nível atual',format:'Modalidade de aula',unset:'Ainda não definido',learning:'Meu perfil de aprendizagem',intro:'Compartilhe seus objetivos e interesses com o professor.',goal:'Objetivo principal',interests:'Áreas de interesse',priorities:'Prioridades de aprendizagem',save:'Salvar perfil de aprendizagem',saved:'Perfil de aprendizagem salvo.',error:'Não foi possível salvar seu perfil de aprendizagem. Tente novamente.',unavailable:'Perfil de aprendizagem temporariamente indisponível.',individual:'Individual',pair:'Dupla',group:'Turma',mixed:'Mista',testSaved:'Somente simulação — sua conta real não foi alterada.',classPreview:'Simulação do link da aula',visitor:'Edição indisponível no modo visitante.'
};
function profileFixture(){
 const en=getLang()==='en';
 return {academic:{student_since:'2025-03-01',proficiency_level:'B1',class_format:'individual'},
 learning:{main_goal:en?'Communicate confidently at work.':'Comunicar-me com confiança no trabalho.',interests:en?'Architecture, travel, technology':'Arquitetura, viagens, tecnologia',priorities:en?'Spontaneous conversation and listening comprehension':'Conversação espontânea e compreensão oral'}};
}
function testProfileState(){
 try{return JSON.parse(sessionStorage.getItem('dc-profile-simulation:'+myProfile.id)||'{}')||{}}catch{return {}}
}
function saveTestProfileState(patch){
 try{sessionStorage.setItem('dc-profile-simulation:'+myProfile.id,JSON.stringify({...testProfileState(),...patch}));}catch(_){}
}
async function loadExtendedProfile(){
 if(isTestStudentProfile(myProfile)||window.__dcGuestDemo){
  const fixture=profileFixture(),state=isTestStudentProfile(myProfile)?testProfileState():{};
  academicProfile=fixture.academic;learningProfile=state.learning||fixture.learning;
  if(isTestStudentProfile(myProfile)){
   myProfile.full_name=state.name||myProfile.full_name;
   myProfile.lesson_weekday=2;myProfile.lesson_time='19:00';
  }
  return;
 }
 const read=async table=>{
  const {data,error}=await sb.from(table).select('*').eq('student_id',myProfile.id).maybeSingle();
  if(error)throw error;
  return data||{};
 };
 const [academic,learning]=await Promise.allSettled([read('student_academic_profiles'),read('student_learning_profiles')]);
 academicProfile=academic.status==='fulfilled'?academic.value:{};
 learningAvailable=learning.status==='fulfilled';
 learningProfile=learningAvailable?learning.value:{};
}
function formatStudentSince(value,copy){
 if(!value)return copy.unset;
 const date=new Date(value+'T12:00:00Z');
 return Number.isNaN(date.getTime())?copy.unset:new Intl.DateTimeFormat(getLang()==='en'?'en-US':'pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(date);
}
function levelName(level){
 const en=getLang()==='en';
 return ({A1:en?'Beginner':'Iniciante',A2:en?'Elementary':'Elementar',B1:en?'Intermediate':'Intermediário',B2:en?'Upper intermediate':'Intermediário superior',C1:en?'Advanced':'Avançado',C2:en?'Proficient':'Proficiente'})[level]||'';
}
function profileHero(){
 const copy=profileCopy(),avatar=myProfile.avatar_url;
 return `<div class="student-profile-hero profile-identity-card">
 <div class="profile-identity-top">${avatar?`<img src="${escapeHtml(avatar)}" alt="" class="student-profile-initial student-profile-hero-photo">`:`<span class="student-profile-initial" aria-hidden="true">${escapeHtml((myProfile.full_name||myProfile.email||'A').trim().split(/\\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase())}</span>`}
 <div><h2 id="profile-hero-name">${escapeHtml(myProfile.full_name||myProfile.email||'')}</h2><p>${copy.since} · ${escapeHtml(formatStudentSince(academicProfile.student_since,copy))}</p></div></div>
 <div class="profile-academic-grid"><div><span>${copy.level}</span><strong>${academicProfile.proficiency_level?escapeHtml(academicProfile.proficiency_level+' · '+levelName(academicProfile.proficiency_level)):copy.unset}</strong></div><div><span>${copy.format}</span><strong>${copy[academicProfile.class_format]||copy.unset}</strong></div></div>
 </div>`;
}
function refreshProfileHero(){
 const old=document.querySelector('.profile-identity-card');
 if(old)old.outerHTML=profileHero();
}
function learningPanel(){
 const copy=profileCopy();
 return `<section class="student-panel profile-learning-panel"><div class="student-panel-head"><h2>${copy.learning}</h2></div><p class="student-muted">${copy.intro}</p>
 ${['main_goal','interests','priorities'].map((key,i)=>`<label for="learning-${key}">${[copy.goal,copy.interests,copy.priorities][i]}</label><textarea id="learning-${key}" maxlength="500" rows="2" ${learningAvailable?'':'disabled'}>${escapeHtml(learningProfile[key]||'')}</textarea>`).join('')}
 <button type="button" class="btn-dark-sm student-primary-action" onclick="saveLearningProfile()" ${learningAvailable?'':'disabled'}>${copy.save}</button>
 <div id="learning-feedback" class="feedback${learningAvailable?'':' show err'}" role="status" aria-live="polite">${learningAvailable?'':copy.unavailable}</div></section>`;
}
async function saveLearningProfile(){
 const copy=profileCopy();
 if(window.__dcGuestDemo){showFeedback('learning-feedback',copy.visitor,false);return;}
 if(!learningAvailable)return;
 const values=Object.fromEntries(['main_goal','interests','priorities'].map(key=>[key,document.getElementById('learning-'+key).value.trim()]));
 if(Object.values(values).some(v=>v.length>500)){showFeedback('learning-feedback',copy.error,false);return;}
 if(isTestStudentProfile(myProfile)){learningProfile=values;saveTestProfileState({learning:values});showFeedback('learning-feedback',copy.testSaved,true);return;}
 const button=document.querySelector('.profile-learning-panel button');button.disabled=true;
 try{
  const {data,error}=await sb.from('student_learning_profiles').upsert({student_id:myProfile.id,...values},{onConflict:'student_id'}).select('main_goal,interests,priorities').single();
  if(error||!data)throw error||Error('not saved');
  learningProfile=data;showFeedback('learning-feedback',copy.saved,true);
 }catch(_){showFeedback('learning-feedback',copy.error,false);}finally{button.disabled=false;}
}

(async function init(){
  const session = await requireSession();
  if (!session) return;

  myProfile = await getMyProfile(session.user.id);
  if (!myProfile) { await signOutAndRedirect(); return; }
  if (!canAccessStudentPortal(myProfile)) { window.location.href = 'admin.html'; return; }
  myProfile = studentPortalProfile(myProfile);

  await syncLanguageFromProfile(myProfile);
  document.getElementById('lang-switcher-container').innerHTML = buildLanguageSwitcher(myProfile.id);
  translateStaticChrome();

  await syncThemeFromProfile(myProfile);
  document.getElementById('theme-toggle-container').innerHTML = buildThemeToggle(myProfile.id);

  document.getElementById('nav-container').innerHTML = buildStudentTopNav('perfil', await isGrammarUnlocked(), await getNotificationCounts(myProfile.id));
  await loadExtendedProfile();
  render();
})().catch(error=>{console.error('Profile unavailable',error);const main=document.getElementById('main-content');if(main)main.textContent=getLang()==='en'?'Unable to load your profile. Reload and try again.':'Não foi possível carregar seu perfil. Recarregue a página.';});


function render(){
  const avatarSrc = myProfile.avatar_url || '';
  const linkAula = myProfile.permanent_lesson_link;
  const WEEKDAY_KEYS = ['weekday_1','weekday_2','weekday_3','weekday_4','weekday_5','weekday_6','weekday_7'];
  const scheduleLabel = myProfile.lesson_weekday && myProfile.lesson_time
    ? `${t(WEEKDAY_KEYS[myProfile.lesson_weekday - 1])}, ${myProfile.lesson_time.slice(0,5)}` : '';

  document.getElementById('main-content').innerHTML = `
    <div class="student-page student-profile-page">
      <header class="student-page-heading">
        <span class="student-page-kicker">${t('profile_kicker')}</span>
        <h1>${t('nav_perfil')}</h1>
        <p>${t('profile_sub')}</p>
      </header>
      ${profileHero()}
      ${learningPanel()}
      <div class="student-section-grid student-grid-main">
        <section class="student-panel">
          <div class="student-panel-head"><h2>${t('profile_personal_heading')}</h2></div>
          <div class="avatar-row student-profile-avatar-row">
            ${avatarSrc ? `<img id="avatar-preview" class="avatar-preview" src="${escapeHtml(avatarSrc)}" alt="${t('photo_name_title')}">` :
              '<div id="avatar-preview" class="avatar-preview"></div>'}
            <div class="student-avatar-picker">
              <label for="avatar-file">${t('photo_name_title')}</label>
              <input id="avatar-file" type="file" accept="image/*">
              <div class="student-muted">${t('photo_hint')}</div>
            </div>
          </div>
          <div id="avatar-feedback" class="feedback" role="status" aria-live="polite"></div>
          <label for="full-name-input">${t('full_name_label')}</label>
          <input id="full-name-input" value="${escapeHtml(myProfile.full_name || '')}">
          <button class="btn-dark-sm student-primary-action" onclick="saveName()">${t('save_name_btn')}</button>
          <div id="name-feedback" class="feedback" role="status" aria-live="polite"></div>
        </section>
        <section class="student-panel">
          <div class="student-panel-head"><h2>${t('profile_class_heading')}</h2></div>
          <label>${t('lesson_link_title')}</label>
          <p class="student-muted">${t('lesson_link_meta')}</p>
          ${isTestStudentProfile(myProfile) ? `<button type="button" class="btn-dark-sm student-secondary-link" onclick="portalAlert(profileCopy().classPreview)">${t('open_lesson_link')} ↗</button>` : linkAula ? `
            <a class="btn-dark-sm student-secondary-link" href="${escapeHtml(linkAula)}" target="_blank" rel="noopener noreferrer">${t('open_lesson_link')} ↗</a>
          ` : `<div class="student-muted student-profile-unset">${t('lesson_link_not_set')}</div>`}
          ${scheduleLabel ? `
            <div class="student-profile-schedule">
              <label>${t('schedule_title')}</label>
              <strong>${escapeHtml(scheduleLabel)}</strong>
            </div>
          ` : ''}
        </section>
      </div>
      <!-- Segurança sempre após informações pessoais e informações de aula. -->
      <section class="student-panel student-profile-security">
        <div class="student-panel-head"><h2>${t('profile_security_heading')}</h2></div>
        <div class="student-security-fields">
          <div><label for="new-pass-1">${t('new_password_label')}</label>
            <input id="new-pass-1" type="password" placeholder="${t('new_password_placeholder')}"></div>
          <div><label for="new-pass-2">${t('confirm_password_label')}</label>
            <input id="new-pass-2" type="password" placeholder="${t('confirm_password_placeholder')}"></div>
        </div>
        <button class="btn-dark-sm student-primary-action" onclick="changePassword()">${t('save_password_btn')}</button>
        <div id="pass-feedback" class="feedback" role="status" aria-live="polite"></div>
      </section>
    </div>
  `;

  document.getElementById('avatar-file').addEventListener('change', uploadAvatar);
}

function showFeedback(id, msg, ok){
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className = 'feedback show ' + (ok ? 'ok' : 'err');
}

async function uploadAvatar(e){
  if(window.__dcGuestDemo){showFeedback('avatar-feedback',profileCopy().visitor,false);return;}
  const file = e.target.files[0];
  if (!file) return;
  if (isTestStudentProfile(myProfile)) {
    if(!file.type.startsWith('image/')){showFeedback('avatar-feedback',t('photo_upload_error'),false);return;}
    const url=URL.createObjectURL(file);myProfile.avatar_url=url;
    const preview=document.getElementById('avatar-preview');
    preview.outerHTML='<img id="avatar-preview" class="avatar-preview" src="'+escapeHtml(url)+'" alt="">';
    refreshProfileHero();showFeedback('avatar-feedback',profileCopy().testSaved,true);return;
  }

  showFeedback('avatar-feedback', t('uploading_photo'), true);

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const filePath = `${myProfile.id}/avatar.${ext}`;

  const { error: uploadError } = await sb.storage
    .from(AVATARS_BUCKET)
    .upload(filePath, file, { upsert: true });

  if (uploadError) {
    showFeedback('avatar-feedback', t('photo_upload_error'), false);
    return;
  }

  const { data: urlData } = sb.storage.from(AVATARS_BUCKET).getPublicUrl(filePath);
  const publicUrl = urlData.publicUrl + '?t=' + Date.now(); // evita cache da foto antiga

  const { error: updateError } = await sb.from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', myProfile.id);

  if (updateError) {
    showFeedback('avatar-feedback', t('photo_save_error'), false);
    return;
  }

  myProfile.avatar_url = publicUrl;
  document.getElementById('avatar-preview').outerHTML =
    `<img id="avatar-preview" class="avatar-preview" src="${publicUrl}" alt="Sua foto">`;
  refreshProfileHero();
  showFeedback('avatar-feedback', t('photo_updated'), true);
}

async function saveName(){
  if(window.__dcGuestDemo){showFeedback('name-feedback',profileCopy().visitor,false);return;}
  const name = document.getElementById('full-name-input').value.trim();
  if (!name) { showFeedback('name-feedback', t('name_empty_error'), false); return; }

  if (isTestStudentProfile(myProfile)) {myProfile.full_name=name;saveTestProfileState({name});refreshProfileHero();showFeedback('name-feedback',profileCopy().testSaved,true);return;}
  const { error } = await sb.from('profiles').update({ full_name: name }).eq('id', myProfile.id);
  if (error) { showFeedback('name-feedback', t('name_save_error'), false); return; }

  myProfile.full_name = name;
  refreshProfileHero();
  showFeedback('name-feedback', t('name_updated'), true);
}

async function changePassword(){
  if(window.__dcGuestDemo){showFeedback('pass-feedback',profileCopy().visitor,false);return;}
  const p1 = document.getElementById('new-pass-1').value;
  const p2 = document.getElementById('new-pass-2').value;

  if (p1.length < 6) { showFeedback('pass-feedback', t('password_min_length_error'), false); return; }
  if (p1 !== p2) { showFeedback('pass-feedback', t('password_mismatch_error'), false); return; }

  if (isTestStudentProfile(myProfile)) {document.getElementById('new-pass-1').value='';document.getElementById('new-pass-2').value='';showFeedback('pass-feedback',profileCopy().testSaved,true);return;}
  const { error } = await sb.auth.updateUser({ password: p1 });
  if (error) { showFeedback('pass-feedback', t('password_change_error'), false); return; }

  document.getElementById('new-pass-1').value = '';
  document.getElementById('new-pass-2').value = '';
  showFeedback('pass-feedback', t('password_changed'), true);
}

function escapeAttr(str){ return escapeHtml(str); }
