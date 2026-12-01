/* Shared portal dialogs. Confirmations resolve only after an explicit choice.
 * The browser's own navigation/unsaved-work warning remains native. */
(function(){
 'use strict';
 const queue=[];let active=null,dialog=null,previousFocus=null;
 const lang=()=>{try{return typeof getLang==='function'&&getLang()==='en'||document.documentElement.lang.toLowerCase().startsWith('en')?'en':'pt';}catch(_){return 'pt';}};
 const words={pt:{notice:'Aviso',success:'Tudo certo',error:'Atenção',confirm:'Confirmar ação',danger:'Confirmar ação',ok:'OK',cancel:'Cancelar',yes:'Confirmar'},en:{notice:'Notice',success:'All set',error:'Attention',confirm:'Confirm action',danger:'Confirm action',ok:'OK',cancel:'Cancel',yes:'Confirm'}};
 function kind(message,confirmation){
  if(confirmation)return /^(excluir|remover|descartar|limpar|cancelar|retomar|delete|remove|discard|clear)\b/i.test(message.trim())?'danger':'confirm';
  if(/(não foi possível|não foi possivel|falha|erro|error|unable|could not|couldn.t|failed|indisponível|invalid|inválid)/i.test(message))return 'error';
  if(/(com sucesso|salv[oa]s?[!.]|enviad[oa]s?[!.]|successfully|saved[!.]|sent[!.])/i.test(message))return 'success';
  return 'notice';
 }
 function ensure(){
  if(dialog)return;
  dialog=document.createElement('dialog');
  dialog.className='portal-dialog';dialog.setAttribute('aria-labelledby','portal-dialog-title');dialog.setAttribute('aria-describedby','portal-dialog-message');
  dialog.innerHTML='<div class="portal-dialog-content"><span class="portal-dialog-mark" aria-hidden="true"></span><h2 id="portal-dialog-title"></h2><p id="portal-dialog-message"></p><div class="portal-dialog-actions"><button type="button" class="portal-dialog-cancel"></button><button type="button" class="portal-dialog-accept"></button></div></div>';
  dialog.querySelector('.portal-dialog-accept').addEventListener('click',()=>finish(true));
  dialog.querySelector('.portal-dialog-cancel').addEventListener('click',()=>finish(false));
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  // A close by an external script is never interpreted as confirmation.
  dialog.addEventListener('close',()=>{if(active&&!dialog.open)finish(false);});
  document.body.append(dialog);
 }
 function finish(value){
  if(!active)return;
  const item=active;active=null;
  if(dialog.open)dialog.close();
  if(previousFocus?.isConnected&&typeof previousFocus.focus==='function')previousFocus.focus({preventScroll:true});
  previousFocus=null;item.resolve(value);
  // Allow the confirmed action to run before displaying any queued notice.
  queueMicrotask(show);
 }
 function show(){
  if(active||!queue.length||!document.body)return;
  ensure();active=queue.shift();const item=active,copy=words[item.language],type=item.type,confirming=item.confirming;
  previousFocus=document.activeElement;
  dialog.dataset.kind=type;dialog.querySelector('#portal-dialog-title').textContent=item.title||copy[type];
  dialog.querySelector('#portal-dialog-message').textContent=item.message;
  dialog.querySelector('.portal-dialog-mark').textContent=type==='success'?'✓':type==='error'||type==='danger'?'!':type==='confirm'?'?':'i';
  const cancel=dialog.querySelector('.portal-dialog-cancel'),accept=dialog.querySelector('.portal-dialog-accept');
  cancel.hidden=!confirming;cancel.textContent=copy.cancel;accept.textContent=confirming?copy.yes:copy.ok;
  dialog.showModal();(confirming?cancel:accept).focus({preventScroll:true});
 }
 function request(message,confirmation,options={}){
  const text=String(message??'');
  return new Promise(resolve=>{queue.push({message:text,confirming:confirmation,type:options.type||kind(text,confirmation),title:options.title,language:options.lang||lang(),resolve});if(document.body)show();else document.addEventListener('DOMContentLoaded',show,{once:true});});
 }
 // Non-blocking notices maintain void return semantics used by validation helpers.
 window.portalAlert=(message,options)=>{void request(message,false,options);};
 window.portalConfirm=(message,options)=>request(message,true,options);
})();
