/* Paint the published 2027 palette before remote auth or settings requests.
   Retain original inline styles for an explicitly authorized identity change. */
(function(){
 'use strict';
 const savedStyles=new WeakMap();
 function convert(target){
  if(!target?.matches||!window.portalBrandColors)return;
  for(const el of [target,...target.querySelectorAll('style,[style]')]){
   const sheet=el.tagName==='STYLE';if(!sheet&&!el.hasAttribute('style'))continue;
   const current=sheet?el.textContent:el.getAttribute('style');
   const prior=savedStyles.get(el);
   const original=prior&&current===prior.transformed?prior.original:current;
   const transformed=window.portalBrandColors(original);
   if(current!==transformed){if(sheet)el.textContent=transformed;else el.setAttribute('style',transformed);}
   savedStyles.set(el,{original,transformed});
  }
 }
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(record.target.tagName==='STYLE')convert(record.target);
   for(const node of record.addedNodes)if(node.nodeType===1)convert(node);
  }
 });
 observer.observe(document.documentElement,{childList:true,subtree:true});
 convert(document.documentElement);
 window.PortalBrandBootstrap={savedStyles,stop(){observer.disconnect();}};
})();
