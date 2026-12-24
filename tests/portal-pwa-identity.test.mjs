import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {inflateSync} from 'node:zlib';
const read=p=>fs.readFileSync(p,'utf8');
const old=JSON.parse(read('manifest-2026.json')),modern=JSON.parse(read('manifest-2027.json')),canonical=JSON.parse(read('manifest.json'));
test('PWA migration preserves application identity, navigation and installation settings',()=>{
 for(const k of ['name','short_name','id','start_url','scope','display','orientation','description'])assert.deepEqual(modern[k],old[k],k);
 assert.deepEqual(canonical,modern,'the URL installed on existing Android devices must serve the current manifest');
 assert.equal(modern.theme_color,'#1E3D2F');assert.equal(modern.background_color,'#F8F9F9');
 assert.equal(old.theme_color,'#16213E');assert.equal(modern.icons.length,2);
 for(const [i,n] of [192,512].entries()){
  const icon=modern.icons[i];assert.equal(icon.src,'icon-'+n+'-2027.png');assert.equal(icon.sizes,n+'x'+n);assert.equal(icon.type,'image/png');
  const png=fs.readFileSync(icon.src);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
  let off=8,palette,parts=[];
  while(off<png.length){const len=png.readUInt32BE(off),tag=png.toString('ascii',off+4,off+8),body=png.subarray(off+8,off+8+len);if(tag==='PLTE')palette=body;if(tag==='IDAT')parts.push(body);off+=12+len;}
  assert.deepEqual([...palette.subarray(0,3)],[30,61,47]);assert.deepEqual([...palette.subarray(-3)],[248,249,249]);
  const raw=inflateSync(Buffer.concat(parts));assert.equal(raw.length,n*(n+1));assert.equal(raw[1],0);assert.ok(raw.includes(16));assert.ok(raw.includes(0));
 }
});
test('published identity controls manifest and Apple icon; teacher preview never changes installation metadata',async()=>{
 let active='2026',button=null;const map=new Map(),calls=[];
 const link=href=>({href,getAttribute(){return this.href},setAttribute(k,v){this.href=v}});
 const manifest=link('manifest.json'),touch=link('icon-192.png'),styles=Object.assign(link('style.css'),{dataset:{portalStyles:'style.css'}});
 const anchor={after(b){button=b}};
 const doc={body:{dataset:{},classList:{contains:k=>k==='admin-crm'}},documentElement:{matches:false},querySelectorAll:s=>s==='link[data-portal-styles]'?[styles]:[],querySelector:s=>({'.sidebar #theme-toggle-container':anchor,'#portal-brand-preview-shortcut':button,'link[rel="manifest"]':manifest,'link[rel="apple-touch-icon"]':touch})[s]||null,createElement(){return {querySelector:()=>({}),setAttribute(){},addEventListener(){},remove(){button=null}}},dispatchEvent(){},addEventListener(){}};
 const sb={auth:{onAuthStateChange(){},async getUser(){return {data:{user:{id:'teacher'}}}}},from(){return {select(){return this},eq(){return this},async single(){return {data:{role:'admin'}}},async maybeSingle(){return {data:{value:active}}}}},async rpc(n,p){calls.push(n);active=p.p_identity;return {data:active}}};
 const window={addEventListener(){}};vm.runInNewContext(read('js/portal-brand.js'),{window,sb,document:doc,location:{pathname:'/admin.html'},sessionStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},CustomEvent:class{},console});
 const brand=window.PortalBrand;await brand.refresh();
 const verify=(year)=>{assert.equal(manifest.href,year==='2027'?'manifest.json':'manifest-2026.json');assert.equal(touch.href,year==='2027'?'icon-192-2027.png':'icon-192.png')};
 verify('2026');brand.setPreview('2027');assert.equal(styles.href,'style-2027.css');verify('2026');assert.equal(calls.length,0);
 await brand.activate('2027');verify('2027');assert.equal(brand.state().preview,null);
 brand.setPreview('2026');verify('2027');assert.equal(styles.href,'style.css');
 await brand.activate('2026');verify('2026');
 active='2027';await brand.refresh();verify('2027');
});
test('all live portal pages expose manifest and touch icon to the shared brand controller',()=>{
 for(const page of ['admin','index','home','aluno','perfil','assuntos','enviar-material','guias-gramatica','recursos','pergunte-ao-daniel','esqueci-senha','atualizar-senha']){
  const html=read(page+'.html');assert.match(html,/rel="manifest" href="manifest\.json"/);assert.match(html,/rel="apple-touch-icon" href="icon-192-2027\.png"/);assert.match(html,/href="style-2027\.css" data-portal-styles="style\.css"/);assert.match(html,/name="theme-color" content="#1E3D2F"/);assert.match(html,/<body data-portal-identity="2027"/);assert.ok(html.indexOf("js/portal-brand-bootstrap.js")<html.indexOf("cdn.jsdelivr.net/npm/@supabase"));assert.match(html,/js\/portal-brand\.js/);
 }
});
