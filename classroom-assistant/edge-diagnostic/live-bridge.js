
(() => {
 const room=location.pathname;
 if(!/^\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?$/i.test(room))return;
 let token=null,active=false,queue=[],busy=false,epoch=0;
 const tellError=(reason='unknown')=>window.postMessage({dcLive:'bridge-v1',kind:'error',reason},location.origin);
 function reset(){epoch++;token=null;active=false;queue=[];}
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(msg.dcLiveArm&&/^[a-f0-9]{32}$/.test(msg.dcLiveArm)&&!token&&!busy){
   busy=true;
   chrome.runtime.sendMessage({dcLiveRequest:{kind:'probe',protocol:3},token:msg.dcLiveArm})
    .then(r=>{if(r?.ok)token=msg.dcLiveArm;reply(r?{...r,protocol:3}:{ok:false,reason:'extension'});})
    .catch(()=>reply({ok:false,reason:'extension'})).finally(()=>{busy=false;});
   return true;
  }
  else if(msg.dcLiveDisarm&&!active){reset();reply({ok:true});}
 });
 async function drain(){
  if(busy)return;busy=true;
  try{
   while(queue.length&&token){
    const item=queue.shift(),version=epoch,secret=token;
    const r=await chrome.runtime.sendMessage({dcLiveRequest:item,token:secret});
    if(epoch!==version)break;
    if(!r?.ok)throw Error(r?.reason||'extension');
    if(item.kind==='stop'||item.kind==='abort'){reset();break;}
   }
  }catch(e){reset();tellError(e.message||'extension');}
  finally{busy=false;}
 }
 window.addEventListener('message',e=>{
  if(!token||e.source!==window||e.origin!==location.origin||location.pathname!==room||e.data?.dcLive!=='audio-v1')return;
  const d=e.data;
  if(d.kind==='cancel'&&!active){reset();return;}
  if(d.kind==='start'&&!active){active=true;queue.push({kind:'start',protocol:3});}
  else if(d.kind==='chunk'&&active&&['teacher','student'].includes(d.role)&&Number.isInteger(d.seq)&&d.seq>=0&&d.seq<140&&typeof d.pcm==='string'&&d.pcm.length<=43692){queue.push({kind:'chunk',role:d.role,seq:d.seq,pcm:d.pcm});}
  else if(['stop','abort'].includes(d.kind)&&active){active=false;if(d.kind==='abort')queue=[];queue.push({kind:d.kind});}
  else return;
  if(queue.length>12){queue=[{kind:'abort'}];active=false;tellError('queue');}
  void drain();
 });
})();
