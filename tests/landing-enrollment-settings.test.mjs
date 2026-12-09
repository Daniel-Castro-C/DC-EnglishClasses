import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const index=fs.readFileSync('landing/index.html','utf8');
const admin=fs.readFileSync('landing/admin.html','utf8');
const availability=fs.readFileSync('landing/availability.js','utf8');
test('landing always displays one shared availability form and the exact permanent copy',()=>{
 assert.ok(index.includes("Indique sua disponibilidade e entraremos em contato para apresentar as possibilidades de aulas. O preenchimento é sem compromisso."));
 assert.equal((index.match(/<!-- SHARED_AVAILABILITY_FORM -->/g)||[]).length,1);
 assert.doesNotMatch(index,/id="(?:interest-enrollment|open-enrollment|availability-grid|lead-form)"|data-enrollment-mode|loadEnrollment\(|enrollment-settings\.js/);
 assert.match(index,/Indicar minha disponibilidade →/);
 assert.match(index,/availability\.js/);
});
test('no enrollment mode controls are presented in the admin and existing lead and agenda tools remain',()=>{
 assert.doesNotMatch(admin,/id="enrollment-mode"|data-admin-page="enrollment-settings"|enrollment-settings\.js/);
 assert.match(admin,/data-admin-page="agenda"/);
 assert.match(admin,/data-admin-page="disponibilidade"/);
});
test('permanent availability form retains all weekday slots, frequency and lead persistence',()=>{
 assert.match(availability,/\['Segunda','Terça','Quarta','Quinta','Sexta'\]/);
 assert.match(availability,/for\(let h=7; h<=21; h\+\+\)/);
 assert.match(availability,/from\('landing_leads'\)\.insert/);
 assert.match(availability,/availability_slots:slots/);
 assert.match(availability,/frequency:Number\(frequency\)/);
});
