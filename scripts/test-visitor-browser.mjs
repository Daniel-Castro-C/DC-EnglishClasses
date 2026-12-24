// Exercise the actual generated visitor pages in Chromium; no live student data.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['landing/build.mjs'],{stdio:'inherit'});
const root=path.resolve('landing/dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.pdf':'application/pdf'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 // Mirror landing/vercel.json cleanUrls:true, including query preservation.
 if(url.pathname.endsWith('.html')){
  url.pathname=url.pathname.slice(0,-5);
  res.writeHead(308,{Location:url.pathname+url.search});res.end();return;
 }
 let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
 if(!fs.existsSync(file)&&fs.existsSync(file+'.html'))file+='.html';
 if(file===root||fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const errors=[],privateRequests=[];
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===base)return route.continue();
   if(url.pathname==='/rest/v1/landing_demo_assets'){
    const keys=['music_slides','music_report','teamwork_correction','grammar_guide','grammar_basic_pt','grammar_basic_en','grammar_intermediate_en','grammar_advanced_en'];
    return route.fulfill({json:keys.map(k=>({asset_key:k,file_path:k+'/fixture.pdf'})),headers:{'access-control-allow-origin':'*'}});
   }
   if(url.hostname.endsWith('.supabase.co'))privateRequests.push(url.pathname);
   return route.abort();
  });
  const page=await context.newPage();
  let navigations=0;
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++;});
  page.on('pageerror',error=>errors.push(String(error)));
  const visible=async selector=>page.locator(selector).first().waitFor({state:'visible',timeout:20000});
  const step=async n=>{
   await page.waitForFunction(n=>document.querySelector('.visitor-tour-counter')?.textContent==='ETAPA '+n+' DE 10'&&!document.querySelector('.visitor-tour-tooltip').hidden,n,{timeout:20000});
   await page.waitForFunction(()=>!document.querySelector('[data-tour=next]').disabled,{},{timeout:20000});
   assert.ok(await page.locator('.visitor-tour-focus').count(),'missing highlight for step '+n+' viewport '+viewport.width);
  };
  await page.goto(base+'/visitor.html');
  await step(1);
  assert.equal(new URL(page.url()).pathname,'/visit/home');
  assert.equal(new URL(page.url()).searchParams.has('visitorTour'),false);
  // A settled page must not continually navigate between clean and .html URLs.
  const initialNavigations=navigations;
  await page.waitForTimeout(1500);
  assert.equal(navigations,initialNavigations,'initial tour redirect loop');
  assert.equal(await page.locator('body').getAttribute('data-portal-identity'),'2027');
  assert.equal(await page.locator('link[data-portal-styles="style.css"]').getAttribute('href'),'style-2027.css');
  assert.equal(await page.locator('.nav-new-badge').count(),0);
  assert.equal(await page.locator('#nav-container a[href="guias-gramatica.html"]').count(),1);
  assert.equal(await page.evaluate(()=>typeof window.PortalBrand.activate),'undefined');
  await visible('.word-dock');
  const dock=await page.locator('.word-dock').evaluate(el=>({background:getComputedStyle(el).backgroundImage,accent:getComputedStyle(el.querySelector('input[type=checkbox]')).accentColor}));
  assert.match(dock.background,/rgb\(30, 61, 47\)/);
  assert.match(dock.background,/rgb\(16, 45, 33\)/);
  assert.equal(dock.accent,'rgb(182, 154, 105)');
  for(let n=2;n<=10;n++){
   await page.locator('[data-tour=next]').click();await step(n);
   assert.ok(!new URL(page.url()).pathname.endsWith('.html'),'expected canonical URL at step '+n);
   if(n===6){assert.equal(new URL(page.url()).pathname,'/visit/guias-gramatica');assert.equal(await page.locator('.visitor-tour-focus').getAttribute('id'),'grammar-level-cards');}
  }
  await page.locator('[data-tour=next]').click();
  await page.locator('.visitor-tour-tooltip').waitFor({state:'hidden'});
  // Restart from a different page: URL continuation must reset to the first step.
  await page.locator('#visitor-restart').click();
  await step(1);
  await page.locator('[data-tour=skip]').click();
  await page.goto(base+'/visitor.html');
  await step(1); // same browser session, explicit landing entry restarts
  const reentryNavigations=navigations;
  await page.waitForTimeout(1000);
  assert.equal(navigations,reentryNavigations,'re-entry redirect loop');
  await page.locator('[data-tour=skip]').click();
  await page.goto(base+'/visit/assuntos.html',{referer:base+'/visit/home.html'});
  await visible('#lesson-topic-form');
  assert.equal(await page.locator('#req-file').isDisabled(),true);
  await page.locator('#lesson-topic-input').fill('A fictional topic');
  await page.locator('#req-submit-btn').click();
  await visible('#visitor-readonly-alert');
  await page.goto(base+'/visit/guias-gramatica.html',{referer:base+'/visit/home.html'});
  await visible('#grammar-level-cards');
  await page.locator('.level-card').first().click();
  await visible('.grammar-material-item');
  assert.equal(await page.locator('.nav-new-badge').count(),0);
  assert.deepEqual(privateRequests,[],'private endpoint requested');
  assert.deepEqual(errors,[],'browser JS errors');
  await page.goto(base+'/visit/perfil.html',{referer:base+'/visit/home.html'});
  await visible('.profile-identity-card');
  assert.match(await page.locator('.profile-academic-grid').innerText(),/B1/);
  await visible('.profile-learning-panel');
  await visible('#full-name-input');await visible('#new-pass-1');
  await page.locator('#learning-main_goal').fill('Visitor attempt');
  await page.locator('.profile-learning-panel button').click();
  assert.match(await page.locator('#learning-feedback').innerText(),/indisponível|unavailable/i);
  assert.deepEqual(privateRequests,[],'visitor profile must not request private tables');
  assert.deepEqual(errors,[],'profile browser errors');
  // Cold first paint: serve the actual portal HTML and local assets, but stop
  // parsing immediately before the remote Supabase SDK. The old implementation
  // painted blue here even though the published setting was already 2027.
  const cold=await context.newPage();
  await cold.route(base+'/cold/**',async route=>{
   const name=decodeURIComponent(new URL(route.request().url()).pathname.slice('/cold/'.length));
   const file=path.resolve(name);
   if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   let body=fs.readFileSync(file);
   if(name.endsWith('.html')){
    const html=body.toString('utf8'),cut=html.indexOf('<script src="https://cdn.jsdelivr.net/npm/@supabase');
    assert.ok(cut>0,'missing SDK boundary: '+name);
    body=html.slice(0,cut)+'</body></html>';
   }
   return route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body});
  });
  for(const name of ['index.html','home.html','perfil.html','aluno.html','assuntos.html','recursos.html','guias-gramatica.html','pergunte-ao-daniel.html','esqueci-senha.html','atualizar-senha.html']){
   await cold.goto(base+'/cold/'+name);
   assert.equal(await cold.locator('body').getAttribute('data-portal-identity'),'2027',name);
   assert.equal(await cold.locator('meta[name="theme-color"]').getAttribute('content'),'#1E3D2F',name);
   assert.equal(await cold.locator('link[data-portal-styles="style.css"]').getAttribute('href'),'style-2027.css',name);
   assert.equal(await cold.locator('link[rel="apple-touch-icon"]').getAttribute('href'),'icon-192-2027.png',name);
   assert.equal(await cold.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ink').trim().toUpperCase()),'#1E3D2F',name);
   assert.equal(await cold.evaluate(()=>typeof window.PortalBrand),'undefined','remote controller must not run');
   assert.equal(await cold.locator('img[src="logo.png"]').count(),0,name);
   if(name==='home.html')assert.equal(await cold.locator('#app-splash').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(248, 249, 249)');
  }
  await cold.close();
  // Inspect the real login markup with the shared generated stylesheet,
  // without loading auth or contacting production services.
  const login=await context.newPage();
  const loginHtml=fs.readFileSync('index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'').replace('<body>','<body data-portal-identity="2027">');
  await login.setContent(loginHtml);
  await login.evaluate(()=>document.body.dataset.portalIdentity='2027');
  // External fonts are deliberately blocked in this isolated test context.
  // Remove only @import declarations, so stylesheet loading cannot reject on a blocked font request.
  await login.addStyleTag({content:fs.readFileSync('style-2027.css','utf8').replace(/@import[^;]+;/g,'')});
  const motifs=await login.locator('#login-screen .login-brand').evaluate(el=>['::before','::after'].map(p=>{const s=getComputedStyle(el,p);return {display:s.display,radius:s.borderRadius,transform:s.transform,border:s.borderTopColor}}));
  // The existing mobile layout intentionally hides the lower corner motif.
  assert.equal(motifs.filter(m=>m.display!=='none').length,viewport.width<=760?1:2);
  for(const motif of motifs.filter(m=>m.display!=='none')){assert.equal(motif.radius,'0px');assert.notEqual(motif.transform,'none');assert.equal(motif.border,'rgba(182, 154, 105, 0.35)');}
  await login.close();
  await context.close();
  console.log('Visitor browser passed: '+viewport.width+'px — automatic entry, 10 steps, restart, re-entry, suggestions, grammar, isolation.');
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
