// Explicit, one-shot macOS integration test. Never retry ambiguous delivery.
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {strict as assert} from 'node:assert';
const apps = ["Clock","Font Book","Utilities/Grapher","Utilities/ColorSync Utility","Utilities/Digital Color Meter","Utilities/Audio MIDI Setup","Utilities/Activity Monitor","Calculator","Chess","Dictionary","Utilities/System Information","Tips"];
const c = new Client({name:'skydive-live',version:'0.1.0-alpha'});
const call = async (tool,args={}) => (await c.callTool({name:'skydive_'+tool,arguments:args})).structuredContent;
const check = name => JSON.parse(execFileSync('/usr/bin/osascript',['-l','JavaScript','Tests/foreground.js',name],{encoding:'utf8',timeout:3000}))[0];
await c.connect(new StdioClientTransport({command:process.execPath,args:['dist/server.js'],env:{SKYDIVE_AUTO:'1'}}));
async function trial(i) {
  const name=apps[i];
  assert(name);
  const before=check(name);
  assert.notEqual(before,'front');
  const s=await call('health_check');
  assert(s.ready && s.automatic && !s.reserved);
  const start=performance.now();
  const elapsed=()=>Math.round(performance.now()-start);
  const prompt='Bring macOS '+name.split('/').at(-1)+' to the foreground. Do nothing else.';
  const delivery=await call('submit_task',{prompt});
  console.log(name,before,elapsed(),delivery);
  if(delivery.event!=='draft_cleared') return false;
  let seen,active,idle,last,stable=0;
  while(elapsed()<105000) {
    const observed=check(name);
    const state=await call('get_status');
    const now=elapsed();
    if(observed==='front'||(observed==='open'&&before==='closed')) seen??=now;
    if(state.stopEnabled) active??=now;
    if(active && state.ready) idle??=now;
    if(last!==observed+state.ready+state.stopEnabled){
      console.log(now,observed,state.ready,state.stopEnabled);
      last=observed+state.ready+state.stopEnabled;
    }
    if(state.ready && state.reserved && seen && observed!=='closed') stable++;
    else stable=0;
    if(stable>=3){
      console.log(JSON.stringify({name,before,seen,active,idle,elapsed:elapsed()}));
      return true;
    }
    await delay(650);
  }
  return false;
}
try {
  for(const index of process.argv.slice(2)){
    if(!await trial(Number(index))){process.exitCode=1;break;}
    execFileSync(process.execPath,['dist/server.js','--release'],{timeout:16000});
  }
} finally { await c.close(); }
