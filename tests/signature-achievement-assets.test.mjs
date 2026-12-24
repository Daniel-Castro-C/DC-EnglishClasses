import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('all 29 approved Signature 2027 PNGs are present before merge',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('js/achievements-2027.js','utf8'),ctx);
 const files=ctx.window.PortalAchievements.catalog.map(b=>b.file);
 const missing=files.filter(file=>!fs.existsSync(file));
 assert.equal(missing.length,0,'Approved badge artwork must be uploaded before merge: '+missing.join(', '));
 for(const file of files){const png=fs.readFileSync(file);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',file);assert.equal(png.readUInt32BE(16),1024,file);assert.equal(png.readUInt32BE(20),1024,file);}
});
