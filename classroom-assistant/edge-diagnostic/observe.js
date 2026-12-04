(() => {
  'use strict';
  // Passive metadata by default. The separate, explicit self-test below
  // is restricted to a dedicated room used by the teacher on two devices.
  const Native = window.RTCPeerConnection;
  if (!Native || window.__dcTrackDiagnostic) return;
  const connections = new Set();
  const observed = new Proxy(Native, {
    construct(target, args, newTarget) {
      const pc = Reflect.construct(target, args, newTarget);
      connections.add(pc);
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'closed') connections.delete(pc);
      });
      return pc;
    }
  });
  window.RTCPeerConnection = observed;
  if (window.webkitRTCPeerConnection === Native) window.webkitRTCPeerConnection = observed;
  function snapshot(includeMuted=false) {
    const local = new Map(), remote = new Map(), senders = new Set(), receivers = new Set(), peers = new Set();
    let activeConnections = 0;
    for (const pc of connections) {
      if (pc.connectionState !== 'connected') continue;
      activeConnections++; peers.add(pc);
      for (const sender of pc.getSenders()) {
        const track = sender.track;
        if(track?.kind==='audio')senders.add(sender);
        if (track?.kind === 'audio' && track.readyState === 'live') local.set(track.id,track);
      }
      for (const receiver of pc.getReceivers()) {
        const track = receiver.track;
        if(track?.kind==='audio')receivers.add(receiver);
        if (track?.kind === 'audio' && track.readyState === 'live' && (includeMuted || !track.muted)) remote.set(track.id,track);
      }
    }
    return { activeConnections, local, remote, senders, receivers, peers };
  }
  Object.defineProperty(window, '__dcTrackDiagnostic', { value: () => {
    const {activeConnections,local,remote}=snapshot();
    return {activeConnections,localTracks:local.size,remoteTracks:remote.size};
  }});
  const activeTracks = tracks => [...tracks.values()].filter(t=>t.enabled!==false&&!t.muted);
  Object.defineProperty(window,'__dcTrackStatus',{value:()=>{
    const p=snapshot(true);
    return {activeConnections:p.activeConnections,localTotal:p.local.size,remoteTotal:p.remote.size,localActive:activeTracks(p.local).length,remoteActive:activeTracks(p.remote).length};
  }});
  const isSelfTestRoom = () => /^\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?$/i.test(window.location.pathname);
  function uniquePair() {
    const {local,remote,senders,receivers,peers}=snapshot(true);
    // Jitsi may retain muted standby receivers alongside the actual P2P audio.
    const localActive=activeTracks(local),remoteActive=activeTracks(remote);
    if(localActive.length!==1||remoteActive.length!==1)return null;
    const [teacher]=localActive,[student]=remoteActive;
    if(teacher===student||teacher.id===student.id||!teacher.enabled||teacher.muted||!student.enabled||student.muted)return null;
    return {teacher,student,senders,receivers,peers,teacherSenders:new Set([...senders].filter(sender=>sender.track===teacher))};
  }
  // Manual, finite self-test: never enabled in ordinary classrooms.
  Object.defineProperty(window, '__dcPrepareSelfTest', {value:()=>{
    if(!isSelfTestRoom())return 'wrong-room';
    if(document.getElementById('dc-selftest-panel'))return 'already-open';
    if(!uniquePair())return 'tracks-unavailable';
    const panel=document.createElement('section');
    panel.id='dc-selftest-panel';
    panel.setAttribute('aria-label','Teste local de áudio');
    Object.assign(panel.style,{position:'fixed',top:'18px',right:'18px',width:'330px',maxWidth:'calc(100vw - 36px)',zIndex:'2147483647',background:'#fff',color:'#1e3d2f',font:'14px system-ui',padding:'18px',boxShadow:'0 4px 25px #0007',borderRadius:'12px'});
    panel.innerHTML='<h2 style="font-size:18px;margin:0 0 10px">Teste local — 30 segundos</h2><p>Somente para você, usando seu computador e celular. Não use com alunos nem terceiros. Serão gerados dois áudios separados no seu computador. Comece com os dois microfones ativos; siga as instruções para silenciar e reativar durante o teste.</p><label style="display:block;margin:12px 0"><input type="checkbox" id="dc-selftest-accept"> Confirmo que sou o único participante, nos dois dispositivos, e autorizo esta captura de teste.</label><p id="dc-selftest-status" role="status">Aguardando autorização.</p><button type="button" id="dc-selftest-start" disabled>Iniciar teste</button> <button type="button" id="dc-selftest-close">Cancelar / descartar</button><div id="dc-selftest-results"></div>';
    document.body.append(panel);
    const $=id=>panel.querySelector('#dc-selftest-'+id);
    const status=$('status'),accept=$('accept'),start=$('start'),close=$('close'),results=$('results');
    const room=window.location.pathname;
    let recorders=[],timer=null,guard=null,aborted=false,running=false,urls=[],pair=null,chunks={},startedAt=0,context=null;
    const channels={};
    // Muted or temporarily detached tracks are treated as silence. No new peer or
    // receiver may be introduced, and a new local track is allowed only from an original sender.
    function currentPair(){
      if(!isSelfTestRoom()||window.location.pathname!==room||!pair||!document.contains(panel))return null;
      const p=snapshot(true);
      if(!p.peers.size||[...p.peers].some(pc=>!pair.peers.has(pc))||[...pair.peers].some(pc=>!p.peers.has(pc)))return null;
      if([...p.receivers].some(r=>!pair.receivers.has(r))||[...p.senders].some(r=>!pair.senders.has(r)))return null;
      const localActive=activeTracks(p.local),remoteActive=activeTracks(p.remote);
      // Never switch to a standby remote receiver, even when the chosen remote is silent.
      if(localActive.length>1||remoteActive.some(t=>t!==pair.student))return null;
      const teacher=localActive[0]||null,student=remoteActive[0]||null;
      if(teacher&&teacher!==pair.teacher&&![...pair.teacherSenders].some(sender=>p.senders.has(sender)&&sender.track===teacher))return null;
      if(teacher&&student&&teacher.id===student.id)return null;
      return {teacher,student};
    }
    function syncSources(){
      const p=currentPair();if(!p)return false;
      for(const role of ['teacher','student']){
        const track=p[role],channel=channels[role];
        const active=track&&track.enabled&&!track.muted?track:null;
        if(channel.track===active)continue;
        channel.source?.disconnect();channel.source=null;channel.track=active;
        if(active){channel.source=context.createMediaStreamSource(new MediaStream([active]));channel.source.connect(channel.destination);}
      }
      return true;
    }
    function releaseGraph(){for(const ch of Object.values(channels)){ch.source?.disconnect();try{ch.silence.stop();}catch(_){}ch.silence.disconnect();ch.destination.stream.getTracks().forEach(t=>t.stop());}if(context&&context.state!=='closed')void context.close().catch(()=>{});}
    function updateInstruction(){const sec=Math.min(30,Math.floor((performance.now()-startedAt)/1000));const instruction=sec<10?'Computador ativo; celular silenciado. Fale no computador.':sec<20?'Computador silenciado; celular ativo. Fale no celular.':'Reative os dois microfones. Mantenha alguns segundos de silêncio.';status.textContent='CAPTURANDO TESTE AUTORIZADO — '+sec+'/30 s. '+instruction;}
    const stopTimers=()=>{clearTimeout(timer);clearInterval(guard);};
    const stopRecorders=()=>recorders.forEach(r=>{if(r.state!=='inactive')try{r.stop();}catch(_){}});
    function discard(msg,remove=false){
      aborted=true;running=false;stopTimers();stopRecorders();releaseGraph();chunks={};urls.forEach(u=>URL.revokeObjectURL(u));urls=[];results.replaceChildren();
      start.disabled=true;accept.disabled=true;status.textContent=msg;
      if(remove){window.removeEventListener('pagehide',onPageHide);panel.remove();}
    }
    const onPageHide=()=>discard('Teste encerrado.',true);
    window.addEventListener('pagehide',onPageHide,{once:true});
    accept.addEventListener('change',e=>{if(e.isTrusted&&!running&&!aborted)start.disabled=!accept.checked;});
    close.addEventListener('click',e=>{if(e.isTrusted)discard('Teste descartado.',true);});
    start.addEventListener('click',async e=>{
      if(!e.isTrusted||!accept.checked||running||aborted||recorders.length)return;
      pair=uniquePair();
      if(!pair||!currentPair()){discard('Trilhas indisponíveis. Reabra o teste.');return;}
      start.disabled=true;accept.disabled=true;running=true;
      status.textContent='CAPTURANDO TESTE AUTORIZADO — fale nos dois dispositivos, um de cada vez.';
      const mime='audio/webm;codecs=opus';
      try{
        if(!MediaRecorder.isTypeSupported(mime))throw Error('Formato indisponível');
        context=new AudioContext();await context.resume();
        if(aborted)return;
        for(const role of ['teacher','student']){
          // Independent stable destination per role. No connection to speakers or other role.
          const destination=context.createMediaStreamDestination();
          const silence=context.createConstantSource();silence.offset.value=0;silence.connect(destination);silence.start();
          channels[role]={destination,silence,track:null,source:null};
          const recorder=new MediaRecorder(destination.stream,{mimeType:mime});
          chunks[role]=[];recorders.push(recorder);
          recorder.addEventListener('dataavailable',event=>{if(!aborted&&event.data.size)chunks[role].push(event.data);});
          recorder.addEventListener('error',()=>discard('Falha na captura; dados descartados.'));
          recorder.addEventListener('stop',()=>{
            if(aborted)return;
            // Wait for each recorder's final chunk and stop event.
            finished.add(role);
            if(finished.size!==2)return;
            running=false;stopTimers();
            if(!currentPair()||performance.now()-startedAt<29000||Object.values(chunks).some(parts=>!parts.length)){discard('Teste incompleto ou trilhas alteradas; dados descartados.');return;}
            releaseGraph();status.textContent='Teste concluído. Baixe os dois arquivos separadamente.';
            for(const name of ['teacher','student']){
              const url=URL.createObjectURL(new Blob(chunks[name],{type:'audio/webm'}));urls.push(url);
              const a=document.createElement('a');a.href=url;a.download='dc-selftest-'+name+'.webm';a.textContent='Baixar '+(name==='teacher'?'Teacher':'Student');a.style.cssText='display:block;margin:10px 0;color:#1e3d2f;text-decoration:underline';results.append(a);
            }
            chunks={};
          });
        }
        if(!syncSources())throw Error('Trilhas alteradas');
        startedAt=performance.now();recorders.forEach(r=>r.start());updateInstruction();
        guard=setInterval(()=>{try{if(!syncSources()){discard('Conexão ou trilha inesperada; teste interrompido e descartado.');return;}updateInstruction();}catch(_){discard('Falha na atualização de trilha; dados descartados.');}},100);
        timer=setTimeout(()=>{if(!currentPair()){discard('Conexão alterada; dados descartados.');return;}stopRecorders();},30000);
      }catch(_){discard('Não foi possível iniciar o teste. Nenhum arquivo será disponibilizado.');}
    });
    const finished=new Set();
    return 'opened';
  }});
})();
