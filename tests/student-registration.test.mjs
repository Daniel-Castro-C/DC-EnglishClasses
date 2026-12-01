import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handleCreateStudent} from '../supabase/functions/create-portal-student/handler.mjs';

function fixture({role='admin',tokenValid=true,createError=null}={}){
 const calls=[];
 const service={auth:{
  async getUser(token){calls.push(['verify',token]);return tokenValid?{data:{user:{id:'caller',app_metadata:{}}}}:{error:Error('bad token')};},
  admin:{async createUser(params){calls.push(['create',params]);return createError?{error:createError}:{data:{user:{id:'new-student',app_metadata:params.app_metadata}}};}}
 },from(table){assert.equal(table,'profiles');return {select(){return this;},eq(col,id){assert.equal(col,'id');assert.equal(id,'caller');return this;},async maybeSingle(){return {data:{role}};}};}};
 const request=(body,token='valid-token')=>new Request('https://example.test/function',{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {calls,run:(body,token)=>handleCreateStudent(request(body,token),service)};
}
const valid={email:' STUDENT@Example.TEST ',password:'Temp-pass!123',role:'admin',app_metadata:{portal_password_change_required:false}};
test('only a verified administrator can create an Auth user',async()=>{
 for(const opts of [{role:'student'},{tokenValid:false}]){
  const f=fixture(opts);const response=await f.run(valid);assert.ok([401,403].includes(response.status));assert.ok(!f.calls.some(c=>c[0]==='create'));
 }
 const f=fixture();assert.equal((await f.run(valid,'')).status,401);assert.equal(f.calls.length,0);
});
test('student creation forces server-owned metadata, confirms email, and never echoes the password or trusts role input',async()=>{
 const f=fixture();const response=await f.run(valid);assert.equal(response.status,201);
 const body=await response.json();assert.deepEqual(body,{id:'new-student',email:'student@example.test'});
 const params=f.calls.find(c=>c[0]==='create')[1];
 assert.deepEqual(params,{email:'student@example.test',password:valid.password,email_confirm:true,app_metadata:{portal_password_change_required:true}});
 assert.doesNotMatch(JSON.stringify(body),/Temp-pass/);
});
test('rejects weak input and refuses to change an existing account',async()=>{
 const f=fixture();assert.equal((await f.run({...valid,password:'123'})).status,400);assert.ok(!f.calls.some(c=>c[0]==='create'));
 const duplicate=fixture({createError:{code:'email_exists'}});const response=await duplicate.run(valid);assert.equal(response.status,409);assert.match((await response.json()).message,/já possui cadastro/);
});
test('portal session and login redirect only accounts with initial-password restriction',async()=>{
 const user={id:'s',app_metadata:{portal_password_change_required:true}},redirects=[];
 const c=vm.createContext({window:{supabase:{createClient(){return {auth:{getSession:async()=>({data:{session:{user}}})}};}},location:{replace:path=>redirects.push(path)}},console});
 vm.runInContext(readFileSync('js/supabaseClient.js','utf8'),c);
 assert.equal(await vm.runInContext('requireSession()',c),null);
 assert.deepEqual(redirects,['atualizar-senha.html?primeiro=1']);
 user.app_metadata.portal_password_change_required=false;assert.equal((await vm.runInContext('requireSession()',c)).user.id,'s');
 const login=readFileSync('index.html','utf8');assert.match(login,/portalRedirectInitialPassword\(session.user\)/);assert.match(login,/portalRedirectInitialPassword\(data.user\)/);
});
test('migration blocks direct API and storage access until a real password hash update, without changing existing accounts',()=>{
 const sql=readFileSync('supabase-student-registration.sql','utf8');
 assert.match(sql,/new.encrypted_password is distinct from old.encrypted_password/);
 assert.match(sql,/old.raw_app_meta_data->>'portal_password_change_required'='true'/);
 assert.match(sql,/before update of encrypted_password on auth.users/);
 assert.match(sql,/as restrictive for all to authenticated/);
 assert.match(sql,/on storage.objects/);
 assert.doesNotMatch(sql,/raw_user_meta_data|update auth.users set/i);
 const page=readFileSync('atualizar-senha.html','utf8');
 assert.match(page,/sb.auth.updateUser\(\{ password: p1 \}\)/);assert.match(page,/sb.auth.refreshSession\(\)/);
 assert.match(page,/portalNeedsPasswordChange\(data.user\)/);
});
test('admin form is connected to the server function and preview has no production auth',()=>{
 const ui=readFileSync('js/admin-student-registration.js','utf8');
 assert.match(ui,/sb.functions.invoke\('create-portal-student'/);
 assert.match(ui,/password.value='';confirm.value=''/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|console\./);
 const preview=readFileSync('admin-menu-preview.html','utf8');assert.match(preview,/preview-student/);assert.doesNotMatch(preview,/supabaseClient\.js/);
});
