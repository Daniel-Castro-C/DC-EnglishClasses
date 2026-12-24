/* Global identity; preview is restricted to the authenticated teacher and teacher test mode. */
(function(){
 'use strict';
 const visitor=window.__dcGuestDemo===true&&location.pathname.includes('/visit/');
 if(location.pathname.includes('/visit/')&&!visitor)return;
 let active='2027',preview=null,loaded=false,request,previewUserId=null;
 let authRevision=0,observedAuthUserId;
 const key='dc-portal-brand-preview',baseKey=key+'-base';
 const savedStyles=window.PortalBrandBootstrap?.savedStyles||new WeakMap();
 let observer=null;
 function recolorInline(target,modern){
  if(!target?.matches)return;
  for(const el of [target,...target.querySelectorAll('style,[style]')]){
   const isSheet=el.tagName==='STYLE';if(!isSheet&&!el.hasAttribute('style'))continue;
   const current=isSheet?el.textContent:el.getAttribute('style'),previous=savedStyles.get(el);
   const original=previous&&current===previous.transformed?previous.original:current;
   const transformed=modern&&window.portalBrandColors?window.portalBrandColors(original):original;
   if(current!==transformed){if(isSheet)el.textContent=transformed;else el.setAttribute('style',transformed);}
   if(modern)savedStyles.set(el,{original,transformed});else savedStyles.delete(el);
  }
 }
 
 function hasPreviewContext(userId){
  if(!userId||!document.querySelector('.sidebar #theme-toggle-container'))return false;
  if(document.body.classList.contains('admin-crm')&&location.pathname.endsWith('/admin.html'))return true;
  try{return sessionStorage.getItem('dc_teacher_student_test_id')===userId;}catch(_){return false;}
 }
 function clearPreview(){
  preview=null;
  try{sessionStorage.removeItem(key);sessionStorage.removeItem(baseKey);}catch(_){}
 }
 async function verifyPreviewAccess(){
  if(!document.querySelector('.sidebar #theme-toggle-container'))return null;
  try{
   const testId=sessionStorage.getItem('dc_teacher_student_test_id');
   if(!hasPreviewContext(testId)&&!(document.body.classList.contains('admin-crm')&&location.pathname.endsWith('/admin.html')))return null;
   const {data:{user},error}=await sb.auth.getUser();
   if(error||!user||!hasPreviewContext(user.id))return null;
   const {data:profile,error:profileError}=await sb.from('profiles').select('role').eq('id',user.id).single();
   return !profileError&&profile?.role==='admin'?user.id:null;
  }catch(_){return null;}
 }
 function restorePreview(){
  if(!loaded||!hasPreviewContext(previewUserId)){clearPreview();return;}
  try{
   const value=sessionStorage.getItem(key),base=sessionStorage.getItem(baseKey);
   // Legacy previews were created before publication; never carry them into 2027.
   const valid=['2026','2027'].includes(value)&&value!==active&&(base===active||(!base&&active==='2026'&&value==='2027'));
   if(!valid){clearPreview();return;}
   preview=value;sessionStorage.setItem(baseKey,active);
  }catch(_){clearPreview();}
 }
 function renderShortcut(){
  const anchor=document.querySelector('.sidebar #theme-toggle-container');
  if(!anchor)return;
  let button=document.querySelector('#portal-brand-preview-shortcut');
  // Once 2027 is the published identity, there is no future preview to offer.
  if(!hasPreviewContext(previewUserId)||(!loaded&&!preview)||(active==='2027'&&!preview)){button?.remove();return;}
  if(!button){
   button=document.createElement('button');button.type='button';button.id='portal-brand-preview-shortcut';
   button.className='theme-toggle-btn portal-brand-preview-shortcut';
   button.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span></span>';
   button.addEventListener('click',()=>{setPreview(preview?null:'2027');window.PortalYearEnd?.refreshBrandView?.();});
   anchor.after(button);
  }
  const en=(document.documentElement.lang||'').toLowerCase().startsWith('en')&&!document.body.classList?.contains('admin-crm');
  const label=preview?(en?'Exit '+preview+' preview':'Sair da prévia '+preview):(en?'Preview 2027 identity':'Prévia da identidade 2027');
  button.querySelector('span').textContent=label;
  button.setAttribute('aria-pressed',String(!!preview));
  button.title=en?'Only changes the appearance in this tab.':'Altera apenas a aparência nesta aba.';
 }
 function apply(){
  if(!hasPreviewContext(previewUserId))clearPreview();
  const identity=preview||active,modern=identity==='2027';
  document.body.dataset.portalIdentity=identity;
  window.PortalBrandBootstrap?.stop();
  if(observer){observer.disconnect();observer=null;}
  recolorInline(document.documentElement,modern);
  if(modern&&typeof MutationObserver!=='undefined'){
   observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)recolorInline(node,true);});
   observer.observe(document.body,{childList:true,subtree:true});
  }
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=modern?'#1E3D2F':'#16213E';
  for(const link of document.querySelectorAll('link[data-portal-styles]')){
   const original=link.dataset.portalStyles,target=modern?original.replace('.css','-2027.css'):original;
   if(link.getAttribute('href')!==target)link.setAttribute('href',target);
  }
  for(const image of document.querySelectorAll('.side-brand img.logo,.login-brand img.logo,.onboarding-logo,#app-splash img,.login-box img.logo')){
   if(!image.dataset.originalBrandSrc)image.dataset.originalBrandSrc=image.getAttribute('src');
   const reverse=!!image.closest('.sidebar,.login-brand');
   image.src=modern?'landing/logo-'+(reverse?'reversa':'principal')+'.svg':image.dataset.originalBrandSrc;
  }
  const favicon=document.querySelector('link[rel="icon"]');
  if(favicon){if(!favicon.dataset.originalBrandSrc)favicon.dataset.originalBrandSrc=favicon.getAttribute('href');favicon.href=modern?'landing/favicon.svg':favicon.dataset.originalBrandSrc;}
  // Installation metadata follows the published identity, never a local preview.
  const publishedModern=active==='2027';
  const manifest=document.querySelector('link[rel="manifest"]');
  if(manifest){const href=publishedModern?'manifest.json':'manifest-2026.json';if(manifest.getAttribute('href')!==href)manifest.setAttribute('href',href);}
  const touchIcon=document.querySelector('link[rel="apple-touch-icon"]');
  if(touchIcon){const href=publishedModern?'icon-192-2027.png':'icon-192.png';if(touchIcon.getAttribute('href')!==href)touchIcon.setAttribute('href',href);}
  renderShortcut();
  document.dispatchEvent(new CustomEvent('portal-brand-updated',{detail:{active,preview,loaded}}));
 }
 async function refresh(){
  if(request)return request;
  const revision=authRevision;
  request=(async()=>{
   try{
    const [permission,setting]=await Promise.all([verifyPreviewAccess(),sb.from('app_settings').select('value').eq('key','portal_visual_identity').maybeSingle()]);
    if(revision!==authRevision)return;
    previewUserId=permission;
    if(setting.error)console.warn('Identidade visual indisponível',setting.error);
    else{
     const next=['2026','2027'].includes(setting.data?.value)?setting.data.value:active;
     if(loaded&&next!==active)clearPreview();
     active=next;loaded=true;
    }
    restorePreview();apply();
   }catch(error){if(revision===authRevision){previewUserId=null;clearPreview();apply();}console.warn('Identidade visual indisponível',error);}
   finally{request=null;if(revision!==authRevision)refresh();}
  })();return request;
 }
 function setPreview(value){
  preview=loaded&&hasPreviewContext(previewUserId)&&['2026','2027'].includes(value)&&value!==active?value:null;
  if(!preview)clearPreview();
  else try{sessionStorage.setItem(key,preview);sessionStorage.setItem(baseKey,active);}catch(_){}
  apply();
 }
 async function activate(value){const {data,error}=await sb.rpc('portal_set_visual_identity',{p_identity:value,p_confirm:true});if(error)throw error;authRevision++;active=data;loaded=true;setPreview(null);}
 // A visitor uses the same visual renderer but cannot preview or activate identities,
 // and does not run the authenticated settings/role queries.
 if(visitor){
  loaded=true;
  window.PortalBrand={refresh:async()=>apply(),state:()=>({active,preview:null,loaded})};
  apply();return;
 }
 window.PortalBrand={refresh,setPreview,activate,renderShortcut,state:()=>({active,preview,loaded})};
 // Auth changes invalidate previous authorization; never trust a cached preview alone.
 sb.auth.onAuthStateChange((event,session)=>{
  const userId=session?.user?.id||null;
  const changed=observedAuthUserId!==undefined&&observedAuthUserId!==userId;
  observedAuthUserId=userId;
  if(event==='SIGNED_OUT'||changed||(previewUserId&&userId!==previewUserId)){
   authRevision++;previewUserId=null;clearPreview();apply();
   setTimeout(refresh,0);
  }
 });
 refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();
