import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync('js/admin-calendar-lessons.js','utf8');
function fixture(group=false){
 const elements=new Map(['cc-history','cc-history-search','cc-history-count','cc-history-results'].map(id=>[id,{hidden:true,value:'',innerHTML:'',textContent:'',addEventListener(name,callback){this[name]=callback;}}]));
 const lessons=[
  {id:'1',student_id:'s1',group_id:group?'g':null,lesson_date:'2026-10-01',title:'Class #1',topic:'Introductions'},
  {id:'2',student_id:'s1',group_id:group?'g':null,lesson_date:'2026-11-01',title:'Class #2',topic:'Conversação e viagens'},
  {id:'3',student_id:'s1',group_id:group?'g':null,lesson_date:'2026-11-08',title:'Business English',topic:'Meetings'},
  {id:'4',student_id:'s1',group_id:group?'g':null,lesson_date:'2026-11-15',title:'Class #4',topic:'Deleted lesson'},
 ];
 if(group)lessons.push({...lessons[1],id:'5',student_id:'s2'},{id:'6',student_id:'s1',group_id:null,lesson_date:'2026-12-01',title:'Individual only',topic:'Private'});
 const ctx={key:group?'group:g':'student:s1',group:group?{id:'g'}:null,members:[{id:'s1'},{id:'s2'}],lessons};
 const c=vm.createContext({ctx,ccContext:()=>ctx,document:{getElementById:id=>elements.get(id)},ccPublishedDetails:(_,date)=>'Topic on '+date,ccEsc:String,formatDate:String,window:{}});
 vm.runInContext(source,c);
 vm.runInContext("ccLessonMap(ctx).set('2026-11-15',{deleteIds:['4']})",c);
 const dates=query=>Array.from(vm.runInContext('ccHistoryDates(ctx,'+JSON.stringify(query)+')',c));
 return {dates,elements,open:()=>vm.runInContext('ccLessonHistory()',c)};
}
for(const group of [false,true])test((group?'Group':'Individual')+': search by title or topic, ignoring case and accents',()=>{
 const {dates}=fixture(group);
 assert.deepEqual(dates('  CONVERSACAO  '),['2026-11-01']);
 assert.deepEqual(dates('class #2'),['2026-11-01']);
 assert.deepEqual(dates('business'),['2026-11-08']);
 assert.deepEqual(dates('deleted'),[]);
 assert.deepEqual(dates('private'),[]);
 assert.deepEqual(dates(''),['2026-11-08','2026-11-01','2026-10-01']);
});
test('search updates results as user types, preserves open action, and clears correctly',()=>{
 const {open,elements}=fixture();
 open();
 const [box,input,count,results]=['cc-history','cc-history-search','cc-history-count','cc-history-results'].map(id=>elements.get(id));
 assert.match(box.innerHTML,/Buscar aula pelo nome/);
 assert.equal(count.textContent,'3 aula(s) encontrada(s)');
 input.value='conversacao';input.input();
 assert.equal(count.textContent,'1 aula(s) encontrada(s)');
 assert.match(results.innerHTML,/ccJump\(&quot;2026-11-01&quot;\)/);
 assert.doesNotMatch(results.innerHTML,/2026-11-08/);
 input.value='xyz';input.input();assert.match(results.innerHTML,/Nenhuma aula encontrada/);
 input.value='';input.input();assert.equal(count.textContent,'3 aula(s) encontrada(s)');
});
