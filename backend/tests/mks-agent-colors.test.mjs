import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

test('MKS agent color persistence, isolated updates and validation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mks-colors-'));
 try{
  // Exercise the actual service with only the Next server-only marker removed
  // and an isolated temporary storage root; never touch production data.
  const source=(await readFile(new URL('../src/server/services/mks-settings.ts',import.meta.url),'utf8'))
    .replace("import 'server-only';",'')
    .replace("'/var/data/salfanet/mks-v45'",JSON.stringify(join(dir,'settings')));
  const modulePath=join(dir,'service.mjs');
  await writeFile(modulePath,stripTypeScriptTypes(source));
  const api=await import(pathToFileURL(modulePath).href);
  assert.deepEqual({... (await api.readMksSettings()).agentColors},{});
  await api.saveMksSection('priceColors',{'3000':'#aabbcc'});
  await Promise.all([api.saveAgentColor('agent-A','#112233'),api.saveAgentColor('agent-B','#445566')]);
  const reloaded=await import(pathToFileURL(modulePath).href+'?reload');
  let settings=await reloaded.readMksSettings();
  assert.deepEqual({...settings.agentColors},{'agent-A':'#112233','agent-B':'#445566'});
  assert.equal(settings.priceColors['3000'],'#aabbcc');
  await assert.rejects(api.saveAgentColor('agent-A','red'));
  await assert.rejects(api.saveAgentColor('../bad','#123456'));
  await reloaded.saveAgentColor('agent-A',null);
  settings=await api.readMksSettings();
  assert.deepEqual({...settings.agentColors},{'agent-B':'#445566'});
  assert.equal(settings.priceColors['3000'],'#aabbcc');
 }finally{await rm(dir,{recursive:true,force:true});}
});
