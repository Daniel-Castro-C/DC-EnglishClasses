const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../js/performance-report.js');
function fixture(){
 const handlers={};
 const dialog={open:true,addEventListener(name,cb){handlers[name]=cb},getBoundingClientRect(){return {left:10,right:110,top:20,bottom:120}}};
 return {dialog,fire(name,x,y,target=dialog){handlers[name]({target,clientX:x,clientY:y})}};
}
test('only a click beginning and ending on exterior closes dialog',()=>{
 const f=fixture();let closes=0;P.bindBackdrop(f.dialog,()=>closes++);
 f.fire('pointerdown',50,50);f.fire('click',50,50);assert.equal(closes,0);
 f.fire('pointerdown',1,1);f.fire('click',1,1);assert.equal(closes,1);
 f.fire('pointerdown',50,50);f.fire('click',1,1);assert.equal(closes,1);
 f.fire('pointerdown',1,1);f.fire('pointercancel',1,1);f.fire('click',1,1);assert.equal(closes,1);
 f.fire('pointerdown',1,1,{});f.fire('click',1,1,{});assert.equal(closes,1);
});
test('print targets only the report and restores the title and classes',()=>{
 const bodyClasses=new Set(),dialogClasses=new Set(),events={};
 global.document={title:'Portal',body:{classList:{add:x=>bodyClasses.add(x),remove:x=>bodyClasses.delete(x)}}};
 global.window={addEventListener:(k,cb)=>events[k]=cb,removeEventListener:k=>delete events[k],print(){assert(bodyClasses.has('pr-printing'));assert(dialogClasses.has('pr-print-target'));assert.equal(document.title,'Performance Report - Class #1');events.afterprint()}};
 const dialog={open:true,classList:{add:x=>dialogClasses.add(x),remove:x=>dialogClasses.delete(x)},querySelector(s){return s==='.pr-report'?{}:{textContent:'Class #1'}}};
 P.printReport(dialog);assert.equal(document.title,'Portal');assert.equal(bodyClasses.size,0);assert.equal(dialogClasses.size,0);assert.equal(Object.keys(events).length,0);
 delete global.document;delete global.window;
});
