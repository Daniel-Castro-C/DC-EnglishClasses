const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
export async function handleCreateStudent(req,service){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{message:'Método não permitido.'});
 try{
  const token=req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if(!token)return reply(401,{message:'Entre novamente no portal.'});
  // The token is verified by Auth, and the role is checked against the stored profile.
  const {data:auth,error:authError}=await service.auth.getUser(token);
  if(authError||!auth?.user)return reply(401,{message:'Sessão inválida ou expirada.'});
  const {data:profile,error:profileError}=await service.from('profiles').select('role').eq('id',auth.user.id).maybeSingle();
  if(profileError||profile?.role!=='admin'||auth.user.app_metadata?.portal_password_change_required===true)return reply(403,{message:'Apenas o administrador pode cadastrar alunos.'});
  let body;try{body=await req.json();}catch{return reply(400,{message:'Preencha o e-mail e a senha inicial.'});}
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
  const password=typeof body?.password==='string'?body.password:'';
  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,{message:'Informe um e-mail válido.'});
  if(password.length<8||new TextEncoder().encode(password).length>72)return reply(400,{message:'A senha inicial precisa ter pelo menos 8 caracteres e no máximo 72 bytes.'});
  // Never trust a requested role or arbitrary metadata from the browser.
  // The existing auth.users insert trigger creates a student profile automatically.
  const {data,error}=await service.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{portal_password_change_required:true}});
  if(error){
   if(['email_exists','user_already_exists'].includes(error.code)||error.status===422&&/already|registered|exists/i.test(error.message||''))return reply(409,{message:'Este e-mail já possui cadastro. Nenhuma conta foi alterada.'});
   if(error.code==='weak_password')return reply(400,{message:'Escolha uma senha inicial mais forte.'});
   return reply(400,{message:'Não foi possível criar a conta. Confira o e-mail e a senha ou tente mais tarde.'});
  }
  if(!data?.user?.id||data.user.app_metadata?.portal_password_change_required!==true)return reply(500,{message:'Não foi possível confirmar o cadastro. Confira a lista de alunos antes de repetir.'});
  return reply(201,{id:data.user.id,email});
 }catch{return reply(500,{message:'Não foi possível concluir o cadastro. Confira a lista de alunos antes de repetir.'});}
}
