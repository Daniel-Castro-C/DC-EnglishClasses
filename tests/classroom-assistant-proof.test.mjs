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
  assert.match(source,/new MediaRecorder\(destination\.stream/);
  assert.match(source,/createMediaStreamSource\(new MediaStream\(\[active\]\)/);
  assert.match(source,/localActive\.length!==1\|\|remoteActive\.length!==1/);
  assert.match(source,/30000/);
  assert.match(source,/pagehide/);
  assert.match(source,/!currentPair\(\)/);
});

test('muting and re-enabling either microphone keeps two independent recording destinations',async()=>{
  const nodes={},recorders=[],sources=[],outputs=[],timers={};let now=0;
  const button=()=>({checked:false,disabled:false,addEventListener(name,fn){this[name]=fn}});
  for(const name of ['accept','start','close','status','results'])nodes[name]=button();
  nodes.results.replaceChildren=()=>{outputs.length=0};nodes.results.append=a=>outputs.push(a);
  const panel={style:{},setAttribute(){},querySelector:id=>nodes[id.replace('#dc-selftest-','')],remove(){}};
  const document={getElementById:()=>null,createElement:tag=>tag==='section'?panel:{style:{}},body:{append(){}},contains:()=>true};
  class PC {constructor(){this.connectionState='connected';this.senders=[];this.receivers=[];}getSenders(){return this.senders}getReceivers(){return this.receivers}addEventListener(){}}
  class AudioContext {constructor(){this.state='running'}resume(){return Promise.resolve()}close(){this.state='closed';return Promise.resolve()}createMediaStreamDestination(){return {stream:{getTracks:()=>[{stop(){}}]}}}createConstantSource(){return {offset:{},connect(){},start(){},stop(){},disconnect(){}}}createMediaStreamSource(stream){const source={stream,connect(dest){this.dest=dest},disconnect(){this.disconnected=true}};sources.push(source);return source}}
  class MediaRecorder {static isTypeSupported(){return true}constructor(stream){this.stream=stream;this.state='inactive';this.events={};recorders.push(this)}addEventListener(name,fn){this.events[name]=fn}start(){this.state='recording'}stop(){this.state='inactive';this.events.dataavailable({data:{size:10}});this.events.stop()}}
  const window={RTCPeerConnection:PC,location:{pathname:'/dc-classroom-selftest-12345678'},addEventListener(){},removeEventListener(){}};
  const ctx=vm.createContext({window,document,AudioContext,MediaRecorder,MediaStream:class {constructor(tracks){this.tracks=tracks}},URL:{createObjectURL:()=>'blob:local',revokeObjectURL(){}},Blob:class{},performance:{now:()=>now},setTimeout(fn,ms){timers.end=fn;assert.equal(ms,30000);return 1},setInterval(fn){timers.tick=fn;return 2},clearTimeout(){},clearInterval(){}});
  vm.runInContext(read('classroom-assistant/edge-diagnostic/observe.js'),ctx);
  const pc=new window.RTCPeerConnection();
  const teacher={id:'teacher',kind:'audio',readyState:'live',enabled:true,muted:false},student={id:'student',kind:'audio',readyState:'live',enabled:true,muted:false};
  pc.senders=[{track:teacher}];pc.receivers=[{track:student}];
  const standby=new window.RTCPeerConnection();
  const standbyAudio={id:'standby',kind:'audio',readyState:'live',enabled:true,muted:true};
  standby.receivers=[{track:standbyAudio}];
  assert.equal(window.__dcTrackStatus().remoteTotal,2);
  assert.equal(window.__dcTrackStatus().remoteActive,1);
  standbyAudio.muted=false;
  assert.equal(window.__dcPrepareSelfTest(),'tracks-unavailable');
  standbyAudio.muted=true;
  assert.equal(window.__dcPrepareSelfTest(),'opened');
  await nodes.start.click({isTrusted:true});assert.equal(recorders.length,0);
  nodes.accept.checked=true;nodes.accept.change({isTrusted:true});await nodes.start.click({isTrusted:true});
  assert.equal(recorders.length,2);assert.notEqual(recorders[0].stream,recorders[1].stream);
  student.muted=true;now=5000;timers.tick();assert.equal(sources[1].disconnected,true);
  assert.equal(recorders[1].state,'recording');
  teacher.enabled=false;student.muted=false;now=12000;timers.tick();assert.equal(sources[0].disconnected,true);assert.equal(recorders[0].state,'recording');
  pc.senders[0].track=null;now=15000;timers.tick();assert.equal(recorders[0].state,'recording');
  pc.senders[0].track=teacher;teacher.enabled=true;now=22000;timers.tick();assert.equal(sources.at(-1).stream.tracks[0],teacher);
  now=30000;timers.end();assert.deepEqual(outputs.map(x=>x.download),['dc-selftest-teacher.webm','dc-selftest-student.webm']);
});
