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
  function snapshot() {
    const local = new Map(), remote = new Map();
    let activeConnections = 0;
    for (const pc of connections) {
      if (pc.connectionState !== 'connected') continue;
      activeConnections++;
      for (const sender of pc.getSenders()) {
        const track = sender.track;
        if (track?.kind === 'audio' && track.readyState === 'live') local.set(track.id,track);
      }
      for (const receiver of pc.getReceivers()) {
        const track = receiver.track;
        if (track?.kind === 'audio' && track.readyState === 'live' && !track.muted) remote.set(track.id,track);
      }
    }
    return { activeConnections, local, remote };
  }
  Object.defineProperty(window, '__dcTrackDiagnostic', { value: () => {
    const {activeConnections,local,remote}=snapshot();
    return {activeConnections,localTracks:local.size,remoteTracks:remote.size};
  }});
  const isSelfTestRoom = () => /^\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?$/i.test(window.location.pathname);
  function uniquePair() {
    const {local,remote}=snapshot();
    if(local.size!==1||remote.size!==1)return null;
    const teacher=[...local.values()][0],student=[...remote.values()][0];
    if(teacher===student||teacher.id===student.id||!teacher.enabled||teacher.muted||!student.enabled)return null;
    return {teacher,student};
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
    panel.innerHTML='<h2 style="font-size:18px;margin:0 0 10px">Teste local — 15 segundos</h2><p>Somente para você, usando seu computador e celular. Não use com alunos nem terceiros. Serão gerados dois áudios separados no seu computador.</p><label style="display:block;margin:12px 0"><input type="checkbox" id="dc-selftest-accept"> Confirmo que sou o único participante, nos dois dispositivos, e autorizo esta captura de teste.</label><p id="dc-selftest-status" role="status">Aguardando autorização.</p><button type="button" id="dc-selftest-start" disabled>Iniciar teste</button> <button type="button" id="dc-selftest-close">Cancelar / descartar</button><div id="dc-selftest-results"></div>';
    document.body.append(panel);
    const $=id=>panel.querySelector('#dc-selftest-'+id);
    const status=$('status'),accept=$('accept'),start=$('start'),close=$('close'),results=$('results');
    const room=window.location.pathname;
    let recorders=[],timer=null,guard=null,aborted=false,running=false,urls=[],pair=null,chunks={},startedAt=0;
    const valid=()=>{const p=uniquePair();return isSelfTestRoom()&&window.location.pathname===room&&p&&pair&&p.teacher===pair.teacher&&p.student===pair.student&&document.contains(panel);};
    const stopTimers=()=>{clearTimeout(timer);clearInterval(guard);};
    const stopRecorders=()=>recorders.forEach(r=>{if(r.state!=='inactive')try{r.stop();}catch(_){}});
    function discard(msg,remove=false){
      aborted=true;running=false;stopTimers();stopRecorders();chunks={};urls.forEach(u=>URL.revokeObjectURL(u));urls=[];results.replaceChildren();
      start.disabled=true;accept.disabled=true;status.textContent=msg;
      if(remove){window.removeEventListener('pagehide',onPageHide);panel.remove();}
    }
    const onPageHide=()=>discard('Teste encerrado.',true);
    window.addEventListener('pagehide',onPageHide,{once:true});
    accept.addEventListener('change',e=>{if(e.isTrusted&&!running&&!aborted)start.disabled=!accept.checked;});
    close.addEventListener('click',e=>{if(e.isTrusted)discard('Teste descartado.',true);});
    start.addEventListener('click',e=>{
      if(!e.isTrusted||!accept.checked||running||aborted||recorders.length)return;
      pair=uniquePair();
      if(!pair||!valid()){discard('Trilhas indisponíveis. Reabra o teste.');return;}
      start.disabled=true;accept.disabled=true;running=true;
      status.textContent='CAPTURANDO TESTE AUTORIZADO — fale nos dois dispositivos, um de cada vez.';
      const mime='audio/webm;codecs=opus';
      try{
        if(!MediaRecorder.isTypeSupported(mime))throw Error('Formato indisponível');
        for(const [role,track] of Object.entries(pair)){
          // Wrap exactly the existing track, not mixed output. Never stop the call's track.
          const recorder=new MediaRecorder(new MediaStream([track]),{mimeType:mime});
          chunks[role]=[];recorders.push(recorder);
          recorder.addEventListener('dataavailable',event=>{if(!aborted&&event.data.size)chunks[role].push(event.data);});
          recorder.addEventListener('error',()=>discard('Falha na captura; dados descartados.'));
          recorder.addEventListener('stop',()=>{
            if(aborted)return;
            // Wait for each recorder's final chunk and stop event.
            finished.add(role);
            if(finished.size!==2)return;
            running=false;stopTimers();
            if(!valid()||performance.now()-startedAt<14000||Object.values(chunks).some(parts=>!parts.length)){discard('Teste incompleto ou trilhas alteradas; dados descartados.');return;}
            status.textContent='Teste concluído. Baixe os dois arquivos separadamente.';
            for(const name of ['teacher','student']){
              const url=URL.createObjectURL(new Blob(chunks[name],{type:'audio/webm'}));urls.push(url);
              const a=document.createElement('a');a.href=url;a.download='dc-selftest-'+name+'.webm';a.textContent='Baixar '+(name==='teacher'?'Teacher':'Student');a.style.cssText='display:block;margin:10px 0;color:#1e3d2f;text-decoration:underline';results.append(a);
            }
            chunks={};
          });
        }
        startedAt=performance.now();recorders.forEach(r=>r.start());
        guard=setInterval(()=>{if(!valid())discard('Trilhas ou sala alteradas; teste interrompido e descartado.');},200);
        timer=setTimeout(()=>{if(!valid()){discard('Trilhas alteradas; dados descartados.');return;}stopRecorders();},15000);
      }catch(_){discard('Não foi possível iniciar o teste. Nenhum arquivo será disponibilizado.');}
    });
    const finished=new Set();
    return 'opened';
  }});
})();
