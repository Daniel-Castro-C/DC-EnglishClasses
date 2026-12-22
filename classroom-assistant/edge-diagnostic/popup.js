function dcFormatTrackStatus(s){
  if(!s)return '';
  return '\n\nConexões ativas: '+s.activeConnections+'\nTrilhas locais ativas: '+s.localActive+' de '+s.localTotal+'\nTrilhas remotas ativas: '+s.remoteActive+' de '+s.remoteTotal+'\n(Sem captura de áudio neste diagnóstico.)';
}
document.getElementById('check').addEventListener('click', async () => {
  const output = document.getElementById('result');
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab?.url || new URL(tab.url).origin !== 'https://meet.jit.si') {
      output.textContent = 'Abra a aba externa do meet.jit.si.'; return;
    }
    const [entry] = await chrome.scripting.executeScript({
      target:{tabId:tab.id}, world:'MAIN',
      func: () => typeof window.__dcTrackDiagnostic === 'function' ? {...window.__dcTrackDiagnostic(),details:typeof window.__dcTrackStatus==='function'?window.__dcTrackStatus():null} : null
    });
    const r = entry?.result;
    if (!r) { output.textContent = 'Recarregue a aba do Jitsi antes de entrar na chamada.'; return; }
    output.textContent = 'Conexões ativas: ' + r.activeConnections + '\nTrilhas locais: ' + r.localTracks +
      '\nTrilhas remotas: ' + r.remoteTracks + '\n\n' +
      (r.localTracks === 1 && r.remoteTracks === 1 ? 'Duas trilhas detectadas. Ainda é necessário validar identidade e consentimento.' : 'Aguardando duas trilhas inequívocas. Nenhuma captura habilitada.')+dcFormatTrackStatus(r.details);
  } catch (_) { output.textContent = 'Não foi possível verificar a aba. Reabra o Jitsi e tente novamente.'; }
});

document.getElementById('selftest').addEventListener('click', async () => {
  const output=document.getElementById('result');
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const url=new URL(tab.url);
    if(url.origin!=='https://meet.jit.si'||!/^\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?$/i.test(url.pathname)){
      output.textContent='Abra uma sala exclusiva dc-classroom-selftest- seguida de pelo menos 8 letras ou números.';return;
    }
    const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:()=>({state:typeof window.__dcPrepareSelfTest==='function'?window.__dcPrepareSelfTest():'reload',details:typeof window.__dcTrackStatus==='function'?window.__dcTrackStatus():null})});
    const messages={'opened':'Leia e confirme o aviso na própria aba do Jitsi.','already-open':'O painel já está aberto na aba.','tracks-unavailable':'Aguardando uma trilha local e uma remota, ambas ativas.','wrong-room':'Sala não permitida.','reload':'Recarregue o Jitsi após atualizar a extensão.'};
    const r=entry?.result;
    output.textContent=(messages[r?.state]||'Teste indisponível.')+dcFormatTrackStatus(r?.details);
    if(r?.state==='opened'||r?.state==='already-open')window.close();
  }catch(_){output.textContent='Não foi possível abrir o teste.';}
});

document.getElementById('live').addEventListener('click',async()=>{
 const output=document.getElementById('result'),token=document.getElementById('token').value.trim();
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const url=new URL(tab.url);
  if(url.origin!=='https://meet.jit.si'||!/^\/dc-classroom-selftest-[a-z0-9-]{8,80}\/?$/i.test(url.pathname))throw Error('Abra apenas sua sala privada de teste.');
  if(!/^[a-f0-9]{32}$/.test(token))throw Error('Cole o código de 32 caracteres mostrado no aplicativo.');
  const arm=await chrome.tabs.sendMessage(tab.id,{dcLiveArm:token});
  if(!arm?.ok||arm?.protocol!==3){
   const reasons={'code-or-host':'Código incorreto. Copie novamente da janela do aplicativo.',unreachable:'Aplicativo desktop indisponível. Abra TESTAR_AO_VIVO.cmd e aguarde o código.',protocol:'Versões incompatíveis. Atualize também o aplicativo.', 'session-running':'Já há um teste ativo. Reinicie o aplicativo.', 'session-aborted':'Teste descartado. Reinicie o aplicativo.', 'session-finished':'Teste concluído. Reinicie o aplicativo.', 'session-draining':'Finalizando teste anterior. Reinicie o aplicativo.',extension:'Extensão desconectada. Feche e reabra a aba do Jitsi.'};
   throw Error(reasons[arm?.reason]||'Não foi possível confirmar a versão do aplicativo e da extensão. Feche os dois, atualize e abra novamente.');
  }
  const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:()=>window.__dcLiveProtocol===3?(window.__dcPrepareLiveTest?.()||'reload'):'reload'});
  if(entry?.result!=='opened'){await chrome.tabs.sendMessage(tab.id,{dcLiveDisarm:true});throw Error(entry?.result==='tracks-unavailable'?'Ative os dois microfones antes de iniciar.':'Feche painéis de teste e recarregue a aba.');}
  window.close();
 }catch(e){output.textContent=e.message||'Recarregue o Jitsi após atualizar a extensão.';}
});
