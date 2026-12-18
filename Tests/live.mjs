// Explicit, one-shot macOS integration test. Never retry ambiguous delivery.
import {observe} from './observation.mjs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {strict as assert} from 'node:assert';
const apps = ["Clock","Font Book","Utilities/Grapher","Utilities/ColorSync Utility","Utilities/Digital Color Meter","Utilities/Audio MIDI Setup","Utilities/Activity Monitor","Calculator","Chess","Dictionary","Utilities/System Information","Tips"];
const [confirmation, ...indices] = process.argv.slice(2);
if (process.platform !== 'darwin' || confirmation !== '--confirm' || indices.length === 0 ||
    indices.some(index => !/^\d+$/.test(index) || Number(index) >= apps.length)) {
  console.error('Live tests send real desktop tasks. On macOS use: npm run test:live -- --confirm 0 [1 ... 11]');
  process.exit(2);
}
const c = new Client({name:'skydive-live',version:'0.2.0-alpha.1'});
const call = async (tool,args={}) => {
  const result = await c.callTool({name:'skydive_'+tool,arguments:args});
  assert.equal(result.isError, false, JSON.stringify(result.structuredContent));
  assert(result.structuredContent);
  return result.structuredContent;
};
const check = name => JSON.parse(execFileSync('/usr/bin/osascript',['-l','JavaScript','Tests/foreground.js',name],{encoding:'utf8',timeout:10000}))[0];
await c.connect(new StdioClientTransport({command:process.execPath,args:['dist/server.js'],env:{
  SKYDIVE_AUTO:'1',
  ...(process.env.SKYDIVE_STATE_DIR ? {SKYDIVE_STATE_DIR:process.env.SKYDIVE_STATE_DIR} : {})
}}));
async function trial(i) {
  const name=apps[i];
  assert(name);
  const before=check(name);
  assert.notEqual(before,'front');
  const s=await call('health_check');
  assert(s.ready && s.stopEnabled===false && !s.operation_busy && s.automatic && !s.reserved);
  const start=performance.now();
  const elapsed=()=>Math.round(performance.now()-start);
  const prompt='Bring macOS '+name.split('/').at(-1)+' to the foreground. Do nothing else.';
  const delivery=await call('submit_task',{prompt});
  console.log(name,before,elapsed(),delivery);
  if(delivery.event!=='draft_cleared') return false;
  assert.match(delivery.task_id ?? '', /^[0-9a-f-]{36}$/i);
  let seen,active,idle,last,stable=0;
  while(elapsed()<105000) {
    const observed=observe(()=>check(name));
    const observedAt=elapsed();
    if(observed===null) {
      console.log(observedAt,'observer_timeout');
      stable=0;
      continue;
    }
    const state=await call('get_status');
    const now=elapsed();
    if(observed==='front') seen??=observedAt;
    assert.equal(state.task_id,delivery.task_id,'Reservation changed during live test');
    if(state.stopEnabled) active??=now;
    if(active && state.ready) idle??=now;
    if(last!==observed+state.ready+state.stopEnabled){
      console.log(now,observed,state.ready,state.stopEnabled);
      last=observed+state.ready+state.stopEnabled;
    }
    if(state.ready && state.stopEnabled===false && !state.operation_busy && state.reserved && seen && observed!=='closed') stable++;
    else stable=0;
    if(stable>=3){
      console.log(JSON.stringify({name,before,seen,active,idle,elapsed:elapsed()}));
      return delivery.task_id;
    }
    await delay(650);
  }
  return false;
}
try {
  for(const index of indices){
    const taskId = await trial(Number(index));
    if(!taskId){process.exitCode=1;break;}
    // Independent app observation plus three idle checks precede local release.
    // Never release a different reservation or retry a failed submission.
    execFileSync(process.execPath,['dist/server.js','--release',taskId],{timeout:18000});
  }
} finally { await c.close(); }
