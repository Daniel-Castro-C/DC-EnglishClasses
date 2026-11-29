/* Global identity; preview is local to the professor's current tab. */
(function(){
 'use strict';
 if(location.pathname.includes('/visit/'))return;
 let active='2026',preview=null,loaded=false,request;
 const key='dc-portal-brand-preview';
 const savedStyles=new WeakMap();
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
 
 try{const value=sessionStorage.getItem(key);if(['2026','2027'].includes(value))preview=value;}catch(_){}
 function apply(){
  const identity=preview||active,modern=identity==='2027';
  document.body.dataset.portalIdentity=identity;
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
  document.dispatchEvent(new CustomEvent('portal-brand-updated',{detail:{active,preview,loaded}}));
 }
 async function refresh(){
  if(request)return request;
  request=(async()=>{try{
   const {data,error}=await sb.from('app_settings').select('value').eq('key','portal_visual_identity').maybeSingle();
   if(error)throw error;active=data?.value==='2027'?'2027':'2026';loaded=true;apply();
  }catch(error){console.warn('Identidade visual indisponível',error);}finally{request=null;}})();return request;
 }
 function setPreview(value){
  preview=['2026','2027'].includes(value)?value:null;
  try{if(preview)sessionStorage.setItem(key,preview);else sessionStorage.removeItem(key);}catch(_){}
  apply();
 }
 async function activate(value){const {data,error}=await sb.rpc('portal_set_visual_identity',{p_identity:value,p_confirm:true});if(error)throw error;active=data;loaded=true;setPreview(null);}
 window.PortalBrand={refresh,setPreview,activate,state:()=>({active,preview,loaded})};
 refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();
