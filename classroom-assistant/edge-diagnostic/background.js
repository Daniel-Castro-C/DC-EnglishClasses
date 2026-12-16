
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 const url=sender.url||'';
 if(sender.id!==chrome.runtime.id||sender.frameId!==0||!/^https:\/\/meet\.jit\.si\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?(?:[?#].*)?$/i.test(url))return;
 const d=msg.dcLiveRequest;
 if(!/^[a-f0-9]{32}$/.test(msg.token||'')||!d||!['probe','start','chunk','stop','abort'].includes(d.kind))return;
 if(d.kind==='chunk'&&(!['teacher','student'].includes(d.role)||!Number.isInteger(d.seq)||d.seq<0||d.seq>=140||typeof d.pcm!=='string'||d.pcm.length>43692))return;
 const body=d.kind==='chunk'?{kind:d.kind,role:d.role,seq:d.seq,pcm:d.pcm}:{kind:d.kind,...(['probe','start'].includes(d.kind)?{protocol:d.protocol}:{})};
 fetch('http://127.0.0.1:8765/live',{method:'POST',headers:{'Content-Type':'application/json','X-DC-Test-Token':msg.token},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)})
 .then(r=>reply({ok:r.ok,status:r.status,reason:r.headers.get('X-DC-Status')||'unknown'}))
 .catch(()=>reply({ok:false,reason:'unreachable'}));
 return true;
});
