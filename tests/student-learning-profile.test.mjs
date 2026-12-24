import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('js/perfil.js','utf8');
const setup=({testMode=true,guest=false,en=false}={})=>{
 const storage=new Map(),writes=[],nodes=new Map(),root={innerHTML:''};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',addEventListener(){},textContent:'',className:''});return nodes.get(id)};
 const context=vm.createContext({console,Intl,Date,requireSession:async()=>null,getLang:()=>en?'en':'pt',t:k=>k,
  escapeHtml:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  isTestStudentProfile:p=>!!p?.is_test_profile,window:{__dcGuestDemo:guest},
  sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  document:{getElementById:id=>id==='main-content'?root:node(id),querySelector:()=>null},
  sb:{from(name){writes.push(name);throw Error('unexpected real request')},auth:{updateUser(){writes.push('password');throw Error('unsafe password write')}},storage:{from(){writes.push('avatar');throw Error('unsafe avatar write')}}}
 });
 vm.runInContext(source,context);
 const run=code=>vm.runInContext(code,context);
 run("myProfile={id:'fixture',full_name:'Test Student',email:'fixture@example.invalid',is_test_profile:"+testMode+"}");
 return {run,root,node,writes,storage};
};
test('teacher simulation renders the full student profile, with academic data and all controls',async()=>{
 const x=setup({en:true});await x.run('loadExtendedProfile()');x.run('render()');
 assert.match(x.root.innerHTML,/Current level/);assert.match(x.root.innerHTML,/B1 · Intermediate/);
 assert.match(x.root.innerHTML,/My Learning Profile/);assert.doesNotMatch(x.root.innerHTML,/Class format|Modalidade/);
 for(const id of ['avatar-file','full-name-input','learning-main_goal','learning-interests','learning-priorities','new-pass-1','new-pass-2'])assert.match(x.root.innerHTML,new RegExp('id="'+id+'"'));
 x.node('full-name-input').value='Test name';await x.run('saveName()');
 x.node('learning-main_goal').value='Test goal';await x.run('saveLearningProfile()');
 x.node('new-pass-1').value=x.node('new-pass-2').value='fictional-test-password';await x.run('changePassword()');
 assert.equal(x.node('new-pass-1').value,'');assert.equal(x.node('new-pass-2').value,'');
 assert.equal(x.writes.length,0);assert.doesNotMatch(JSON.stringify([...x.storage]),/fictional-test-password/);
 assert.match(JSON.stringify([...x.storage]),/Test goal/);
});
test('visitor uses example data without writing academic or learning records',async()=>{
 const x=setup({testMode:false,guest:true});await x.run('loadExtendedProfile()');x.run('render()');
 assert.match(x.root.innerHTML,/Meu perfil de aprendizagem/);await x.run('saveLearningProfile()');assert.equal(x.writes.length,0);
});
