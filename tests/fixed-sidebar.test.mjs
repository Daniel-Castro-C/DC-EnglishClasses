import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('both identities pin desktop navigation and scroll long menus independently without changing the mobile drawer',()=>{
 for(const file of ['style.css','style-2027.css']){
  const css=fs.readFileSync(file,'utf8');
  const desktop=css.match(/@media\(min-width:861px\)\{\s*\.app-shell > \.sidebar\{([^}]+)\}/)?.[1];
  assert.ok(desktop,file);
  for(const property of ['position:sticky','top:0','align-self:flex-start','height:100vh','height:100dvh','overflow-y:auto','overscroll-behavior-y:contain'])assert.ok(desktop.includes(property),file+' '+property);
  assert.match(css,/\.app-shell > \.sidebar > \*\{flex-shrink:0;\}/);
  assert.match(css,/@media\(max-width:860px\)\{[\s\S]*?\.app-shell \.sidebar\{\s*position:fixed;top:0;left:0;bottom:0;/);
  assert.match(css,/\.app-shell \.sidebar\.open\{transform:translateX\(0\);\}/);
 }
});
test('student and admin pages share the same app-shell sidebar stylesheet',()=>{
 for(const file of ['admin.html','home.html','aluno.html','recursos.html','perfil.html','guias-gramatica.html','pergunte-ao-daniel.html','enviar-material.html']){
  const html=fs.readFileSync(file,'utf8');
  assert.match(html,/href="style-2027.css" data-portal-styles="style.css"/,file);
  assert.match(html,/class="app-shell">\s*<(?:div|aside) class="sidebar"/,file);
 }
});
