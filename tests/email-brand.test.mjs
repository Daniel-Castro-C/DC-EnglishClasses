import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('email branding follows published identity without changing notification content or sending during preview',async()=>{
 let active='2026',preview='2027',sent=[];
 const emailjs={init(){},async send(service,template,payload){sent.push(payload)}};
 const window={emailjs,PortalBrand:{state:()=>({active,preview})}};
 const ctx={window,emailjs,console};
 vm.runInNewContext(fs.readFileSync('js/emailConfig.js','utf8'),ctx);
 assert.equal(sent.length,0);
 await ctx.sendLessonNotification('test@example.invalid','Test','Message','Subject','<p>Attachment</p>');
 assert.equal(sent[0].brand_color,'#16213E');
 assert.equal(sent[0].brand_accent,'#5B93C4');
 active='2027';preview='2026';
 await ctx.sendLessonNotification('test@example.invalid','Test','Message','Subject','<p>Attachment</p>');
 assert.equal(sent[1].brand_color,'#1E3D2F');
 assert.equal(sent[1].brand_accent,'#557B64');
 assert.match(sent[1].brand_logo_url,/icon-192-2027\.png$/);
 for(const p of sent){assert.equal(p.message,'Message');assert.equal(p.subject,'Subject');assert.equal(p.attachment_html,'<p>Attachment</p>');assert.equal(p.to_email,'test@example.invalid')}
 active='2026';assert.equal(ctx.portalEmailBrand().color,'#16213E');
 const admin=fs.readFileSync('js/admin.js','utf8');
 assert.ok(admin.includes('background-color:${portalEmailBrand().accent}'));
 assert.ok(admin.includes('color:${portalEmailBrand().muted}'));
});
