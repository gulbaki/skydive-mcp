import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,copyFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';

test('STDIO validation, manual draft and two-client exclusion',async t=>{
  const dir=await mkdtemp('.build/mock-');
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(dir+'/dist');
  await mkdir(dir+'/.build');
  await copyFile('dist/server.js',dir+'/dist/server.js');
  await writeFile(dir+'/.build/skydive',`#!/bin/sh
case "$1" in
 draft) if [ "$(cat)" = "startup-test" ]; then
   echo '{"status":"unknown","reason":"panel_timeout"}'
   exit 1
 fi
 cat >/dev/null; echo '{"status":"waiting_for_user","event":"draft_verified"}';;
 submit) cat >/dev/null; echo '{"status":"unknown","event":"draft_cleared"}';;
 *) echo '{"status":"unknown","ready":true,"stopEnabled":false}';;
esac`,{mode:0o700});
  async function connect(auto){
    const c=new Client({name:'test',version:'1'});
    await c.connect(new StdioClientTransport({command:process.execPath,args:[dir+'/dist/server.js'],env:{SKYDIVE_AUTO:auto}}));
    t.after(()=>c.close());
    return c;
  }
  const a=await connect('0'),b=await connect('1');
  assert.deepEqual((await a.listTools()).tools.map(x=>x.name).sort(),
    ['skydive_get_status','skydive_health_check','skydive_start_session','skydive_submit_task']);
  const send=(c,prompt)=>c.callTool({name:'skydive_submit_task',arguments:{prompt}});
  for(const bad of [' ','a\nb','x'.repeat(501)])assert.equal((await send(a,bad)).isError,true);
  const failed=await send(a,'startup-test');
  assert.equal(failed.structuredContent.reason,'panel_timeout');
  assert.equal(failed.structuredContent.reserved,false);
  const draft=await send(a,'test');
  assert.equal(draft.structuredContent.status,'waiting_for_user');
  assert.equal((await send(b,'test')).isError,true);
  const blocked=await b.callTool({name:'skydive_start_session',arguments:{}});
  assert.equal(blocked.structuredContent.reason,'reserved');
  assert.equal((await b.callTool({name:'skydive_get_status',arguments:{}})).structuredContent.reserved,true);
  await rm(dir+'/.build/task-active',{recursive:true});
  const calls=await Promise.all([send(b,'test'),send(b,'test')]);
  assert.equal(calls.filter(x=>x.isError).length,1);
  assert.equal(calls.find(x=>!x.isError).structuredContent.status,'unknown');
});
