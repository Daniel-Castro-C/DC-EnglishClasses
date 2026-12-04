import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');

test('consent preview is not accessible outside teacher test mode',()=>{
  const window={}; const ctx=vm.createContext({window});
  vm.runInContext(read('js/classroom-consent-preview.js'),ctx);
  assert.equal(window.classroomConsentPreview('pt'),false);
});
test('simulated authorization remains local, refusal clears preference, cancel does not change it',()=>{
  let current, html; const notices=[];
  const button=choice=>({dataset:{choice},focus(){},addEventListener(_,fn){this.click=fn}});
  const document={
    activeElement:{focus(){}},getElementById:()=>current,
    body:{append(el){current=el}},
    createElement(){
      const buttons=['accept','decline','cancel'].map(button);
      return {open:false,setAttribute(){},set innerHTML(v){html=v},addEventListener(){},
        querySelectorAll:()=>buttons,querySelector:()=>buttons[1],showModal(){this.open=true},
        close(){this.open=false},remove(){current=null},buttons};
    }
  };
  const window={__dcTeacherTestMode:true};const ctx=vm.createContext({window,document,portalAlert:v=>notices.push(v)});
  vm.runInContext(read('js/classroom-consent-preview.js'),ctx);
  function view(){assert.equal(window.classroomConsentPreview('pt'),true);return html;}
  assert.match(view(),/Autorizar e entrar/);
  current.buttons[0].click();
  assert.match(notices[0],/Nenhuma chamada ou captura/);
  assert.match(view(),/Você autorizou a transcrição/);
  current.buttons[2].click();
  assert.match(view(),/Você autorizou a transcrição/);
  current.buttons[1].click();
  assert.match(view(),/Autorizar e entrar/);
});
test('WebRTC diagnostic counts only live connected audio tracks without reading samples',()=>{
  class PC {
    constructor(){this.connectionState='new';this.senders=[];this.receivers=[];this.handlers={};}
    getSenders(){return this.senders}
    getReceivers(){return this.receivers}
    addEventListener(name,fn){this.handlers[name]=fn}
  }
  const window={RTCPeerConnection:PC}; const ctx=vm.createContext({window});
  vm.runInContext(read('classroom-assistant/edge-diagnostic/observe.js'),ctx);
  const native=window.RTCPeerConnection;
  const a=new native(), b=new native();
  const audio=id=>({track:{kind:'audio',id,readyState:'live',muted:false}});
  a.senders=[audio('teacher')];a.receivers=[audio('student')];a.connectionState='connected';
  b.senders=[audio('teacher')];b.receivers=[audio('other')];b.connectionState='connected';
  assert.equal(window.__dcTrackDiagnostic().localTracks,1);
  assert.equal(window.__dcTrackDiagnostic().remoteTracks,2);
  b.connectionState='closed';b.handlers.connectionstatechange();
  assert.deepEqual({...window.__dcTrackDiagnostic()},{activeConnections:1,localTracks:1,remoteTracks:1});
  a.receivers[0].track.muted=true;
  assert.equal(window.__dcTrackDiagnostic().remoteTracks,0);
});

test('audio self-test cannot open in an ordinary meeting and requires two tracks',()=>{
  class PC {
    constructor(){this.connectionState='connected';}
    getSenders(){return []}
    getReceivers(){return []}
    addEventListener(){}
  }
  const window={RTCPeerConnection:PC,location:{pathname:'/ordinary-lesson'}};
  const ctx=vm.createContext({window,document:{getElementById:()=>null}});
  vm.runInContext(read('classroom-assistant/edge-diagnostic/observe.js'),ctx);
  assert.equal(window.__dcPrepareSelfTest(),'wrong-room');
  window.location.pathname='/dc-classroom-selftest-12345678';
  assert.equal(window.__dcPrepareSelfTest(),'tracks-unavailable');
});
test('self-test source requires explicit trusted activation and creates a separate recorder per unique track',()=>{
  const source=read('classroom-assistant/edge-diagnostic/observe.js');
  assert.match(source,/!e\.isTrusted\|\|!accept\.checked/);
  assert.match(source,/new MediaRecorder\(new MediaStream\(\[track\]\)/);
  assert.match(source,/local\.size!==1\|\|remote\.size!==1/);
  assert.match(source,/15000/);
  assert.match(source,/pagehide/);
  assert.match(source,/!valid\(\)/);
});
