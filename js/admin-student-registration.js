/* Student registration uses an admin-authenticated server function. Passwords
   are never persisted, logged, sent by email, or written to the profiles table. */
function openStudentRegistration(){
 currentStudent=null;currentView='student-registration';renderNav();
 renderStudentRegistration(document.getElementById('main-content'),{
  async create(email,password){
   const {data,error}=await sb.functions.invoke('create-portal-student',{body:{email,password}});
   if(error){
    let message;try{message=(await error.context?.json())?.message;}catch{}
    throw Error(message||'Não foi possível concluir o cadastro. Confira a lista de alunos antes de tentar novamente.');
   }
   if(!data?.id)throw Error('Não foi possível confirmar o cadastro. Confira a lista de alunos.');
   return data;
  },
  async refresh(){await loadStudents();renderNav();},
  open(id){openStudent(id);}
 });
}
function renderStudentRegistration(root,actions){
 root.innerHTML='<div class="topline"><div><h1>Adicionar aluno</h1><p class="sub">Crie uma conta de acesso ao portal.</p></div></div><section class="box"><h3>Dados de acesso</h3><p class="small-note">O aluno deverá alterar a senha inicial no primeiro acesso, antes de consultar suas aulas e materiais. Informe os dados de acesso ao aluno por um canal privado.</p><form id="student-registration-form" autocomplete="off"><label for="registration-email">E-mail do aluno</label><input id="registration-email" type="email" placeholder="aluno@exemplo.com" required maxlength="254" autocomplete="off"><label for="registration-password">Senha inicial</label><input id="registration-password" type="password" required minlength="8" maxlength="72" autocomplete="new-password" placeholder="Mínimo de 8 caracteres"><label for="registration-confirm">Confirmar senha inicial</label><input id="registration-confirm" type="password" required minlength="8" maxlength="72" autocomplete="new-password" placeholder="Repita a senha inicial"><button type="submit" class="btn-dark-sm">Cadastrar aluno</button><p id="registration-feedback" role="status" aria-live="polite" class="small-note"></p><button type="button" id="registration-open" class="btn-ghost" hidden>Configurar perfil do aluno</button></form></section>';
 const find=selector=>root.querySelector(selector),form=find('form'),email=find('#registration-email'),password=find('#registration-password'),confirm=find('#registration-confirm'),feedback=find('#registration-feedback'),open=find('#registration-open'),button=find('[type=submit]');
 let busy=false;
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  open.hidden=true;feedback.textContent='';
  if(password.value!==confirm.value){feedback.textContent='As senhas não coincidem.';return;}
  if(password.value.length<8||new TextEncoder().encode(password.value).length>72){feedback.textContent='Informe uma senha de pelo menos 8 caracteres e até 72 bytes.';return;}
  busy=true;button.disabled=true;button.textContent='Cadastrando...';
  const address=email.value.trim(),secret=password.value;
  password.value='';confirm.value='';
  try{
   const student=await actions.create(address,secret);
   if(!form.isConnected)return;
   email.value='';feedback.textContent='Aluno cadastrado com sucesso: '+student.email+'. A troca de senha será obrigatória no primeiro acesso.';
   open.hidden=false;open.onclick=()=>actions.open(student.id);
   try{await actions.refresh();}catch{feedback.textContent+=' Atualize a lista de alunos para consultar o perfil.';}
  }catch(error){if(form.isConnected)feedback.textContent=error.message||'Não foi possível cadastrar o aluno.';}
  finally{busy=false;if(form.isConnected){button.disabled=false;button.textContent='Cadastrar aluno';}}
 };
}
