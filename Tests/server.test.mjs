import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, cp, mkdir, writeFile, readFile, rm, symlink, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';

const execute = promisify(execFile);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, timeout = 4000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await delay(20); }
  throw Error('condition was not observed');
}
const helper = `#!${process.execPath}
import {appendFileSync, existsSync, writeFileSync} from 'node:fs';
const action = process.argv[2];
if (process.env.TEST_ACTIONS) appendFileSync(process.env.TEST_ACTIONS, action + '\\n');
let prompt = '';
process.stdin.setEncoding('utf8').on('data', x => prompt += x).on('end', () => {
  const emit = (value, code = 0) => { console.log(JSON.stringify(value)); process.exitCode = code; };
  if (prompt === 'hang') {
    process.on('SIGTERM', () => {});
    writeFileSync(process.env.TEST_PID, String(process.pid));
    setInterval(() => {}, 1000);
  } else if (prompt === 'prewrite') emit({status:'unknown',reason:'not_ready',mutationPossible:false},1);
  else if (prompt === 'postwrite') emit({status:'unknown',reason:'write_uncertain',mutationPossible:true},1);
  else if (prompt === 'malformed') console.log('not json');
  else if (prompt === 'nonzero') emit({status:'waiting_for_user',event:'draft_verified'},2);
  else if (prompt === 'barrier' || (action === 'open' && process.env.TEST_HOLD_OPEN === '1')) {
    writeFileSync(process.env.TEST_PID, String(process.pid));
    const barrier = setInterval(() => {
      if (!existsSync(process.env.TEST_RELEASE)) return;
      clearInterval(barrier);
      emit(action === 'open' ? {status:'unknown',ready:true} : {status:'waiting_for_user',event:'draft_verified'});
    }, 10);
  } else if (action === 'draft') emit({status:'waiting_for_user',event:'draft_verified'});
  else if (action === 'submit') emit({status:'unknown',event:'draft_cleared'});
  else if (action === 'stop') emit({status:'unknown',event:'stop_disabled'});
  else emit({status:'unknown',ready:process.env.TEST_NOT_IDLE !== '1',stopEnabled:false});
});
`;

async function fixture(t, options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'skydive-mcp-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const state = join(root, 'state');
  const actions = join(root, 'actions');
  const pidFile = join(root, 'pid');
  const releaseFile = join(root, 'release-helper');
  const installs = [];
  for (const name of ['a','b']) {
    const dir = join(root, name);
    await mkdir(join(dir, '.build'), {recursive:true});
    await cp(resolve('dist'), join(dir, 'dist'), {recursive:true});
    await writeFile(join(dir, 'package.json'), '{"type":"module"}');
    await symlink(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
    if (!options.missing) await writeFile(join(dir,'.build','skydive'), helper, {mode:0o700});
    installs.push(dir);
  }
  const env = {...process.env, SKYDIVE_STATE_DIR:state, SKYDIVE_AUTO:'0', TEST_ACTIONS:actions, TEST_PID:pidFile, TEST_RELEASE:releaseFile, ...options.env};
  const clients = [];
  t.after(async () => { await Promise.all(clients.map(client => client.close())); });
  async function connect(index = 0, extra = {}) {
    const client = new Client({name:'test',version:'1'});
    const transport = new StdioClientTransport({command:process.execPath,args:[join(installs[index],'dist','server.js')],env:{...env,...extra},stderr:'pipe'});
    transport.stderr?.resume();
    await client.connect(transport);
    clients.push(client);
    return client;
  }
  async function cli(args, index = 0) {
    try {
      const result = await execute(process.execPath, [join(installs[index],'dist','server.js'),...args], {env,timeout:18000});
      return {code:0,...JSON.parse(result.stdout)};
    } catch (error) {
      if (!error.stdout) throw error;
      return {code:error.code,...JSON.parse(error.stdout)};
    }
  }
  const seen = async () => { try { return (await readFile(actions,'utf8')).trim().split('\n'); } catch { return []; } };
  const started = async () => { try { await access(pidFile); return true; } catch { return false; } };
  const unblock = () => writeFile(releaseFile, 'release');
  return {root,state,installs,env,pidFile,connect,cli,seen,started,unblock};
}
const send = (client,prompt,options) => client.callTool({name:'skydive_submit_task',arguments:{prompt}},undefined,options);
const status = client => client.callTool({name:'skydive_get_status',arguments:{}});
const start = client => client.callTool({name:'skydive_start_session',arguments:{}});

test('real stdio validation, metadata privacy, shared reservation across installations and verified release', async t => {
  const f=await fixture(t), a=await f.connect(), b=await f.connect(1,{SKYDIVE_AUTO:'1'});
  const tools=(await a.listTools()).tools;
  assert.deepEqual(tools.map(x=>x.name).sort(),['skydive_get_status','skydive_health_check','skydive_start_session','skydive_stop_task','skydive_submit_task']);
  assert.equal(tools.find(x=>x.name==='skydive_health_check').annotations.readOnlyHint,true);
  assert.ok(tools.every(x=>x.outputSchema));
  for(const bad of [' ','a\nb','x'.repeat(501),'\ud800']) assert.equal((await send(a,bad)).isError,true);
  assert.deepEqual(await f.seen(),[]);
  const prompt='Türkçe not: gözlük 👨‍👩‍👧‍👦';
  const draft=(await send(a,prompt)).structuredContent;
  assert.equal(draft.status,'waiting_for_user');
  assert.equal(draft.phase,'waiting_for_user');
  assert.equal(draft.automatic,false);
  assert.equal(draft.reserved,true);
  const metadata=await readFile(join(f.state,'task-active','task.json'),'utf8');
  assert.equal(metadata.includes(prompt),false);
  assert.deepEqual(Object.keys(JSON.parse(metadata)).sort(),['created_at','phase','task_id','version']);
  assert.equal((await send(b,'second')).structuredContent.reason,'reserved');
  assert.equal((await start(b)).structuredContent.reason,'reserved');
  assert.equal((await status(b)).structuredContent.task_id,draft.task_id);
  assert.equal((await f.cli(['--release',randomUUID()])).reason,'task_id_mismatch');
  assert.equal((await f.cli(['--release'])).reason,'task_id_required');
  assert.equal((await f.cli(['--release',draft.task_id])).event,'reservation_released');
  const auto=(await send(b,'next')).structuredContent;
  assert.equal(auto.event,'draft_cleared');
  assert.equal(auto.phase,'submitted_unknown');
  assert.notEqual(auto.task_id,draft.task_id);
  assert.equal((await f.cli(['--release',draft.task_id])).reason,'task_id_mismatch');
  assert.equal((await status(a)).structuredContent.task_id,auto.task_id);
});

test('pre-write native failure and missing helper release; uncertain helper outcomes stay reserved', async t => {
  const f=await fixture(t), client=await f.connect();
  const failure=(await send(client,'prewrite')).structuredContent;
  assert.equal(failure.reason,'not_ready');
  assert.equal(failure.reserved,false);
  for(const [prompt,reason] of [['postwrite','write_uncertain'],['malformed','bridge_invalid_response'],['nonzero','bridge_failed']]) {
    const result=(await send(client,prompt)).structuredContent;
    assert.equal(result.reason,reason);
    assert.equal(result.reserved,true);
    assert.equal(result.phase,'delivery_unknown');
    assert.equal((await f.cli(['--release',result.task_id])).code,0);
  }
  const missing=await fixture(t,{missing:true}), other=await missing.connect();
  const result=(await send(other,'test')).structuredContent;
  assert.equal(result.reason,'bridge_unavailable');
  assert.equal(result.reserved,false);
});

test('stop requires current local ID and explicit session confirmation, retains reservation', async t => {
  const f=await fixture(t), client=await f.connect();
  const task=(await send(client,'test')).structuredContent;
  const stop=(args)=>client.callTool({name:'skydive_stop_task',arguments:args});
  assert.equal((await stop({task_id:task.task_id})).isError,true);
  assert.equal((await stop({task_id:randomUUID(),confirm_current_session:true})).structuredContent.reason,'task_id_mismatch');
  assert.equal((await f.seen()).includes('stop'),false);
  const stopped=(await stop({task_id:task.task_id,confirm_current_session:true})).structuredContent;
  assert.equal(stopped.event,'stop_disabled');
  assert.equal(stopped.status,'unknown');
  assert.equal(stopped.reserved,true);
  assert.equal(stopped.phase,'stop_requested');
});

test('start, submit, stop and local release cannot race an in-flight mutation', async t => {
  const f=await fixture(t), a=await f.connect(), b=await f.connect(1);
  const sending=send(a,'barrier');
  let current, completed;
  try {
    await until(f.started);
    current=await f.cli(['--reservation']);
    assert.equal(current.phase,'preparing');
    assert.equal((await start(b)).structuredContent.reason,'operation_busy');
    assert.equal((await send(b,'test')).structuredContent.reason,'operation_busy');
    assert.equal((await f.cli(['--release',current.task_id])).reason,'operation_busy');
    assert.equal((await b.callTool({name:'skydive_stop_task',arguments:{task_id:current.task_id,confirm_current_session:true}})).structuredContent.reason,'operation_busy');
  } finally {
    await f.unblock();
    completed=await sending;
  }
  assert.equal(completed.structuredContent.task_id,current.task_id);
  assert.deepEqual(await f.seen(),['draft']);
});

test('start-session takes the same cross-install mutation gate before there is a reservation', async t => {
  const f=await fixture(t,{env:{TEST_HOLD_OPEN:'1'}}), a=await f.connect(), b=await f.connect(1);
  const opening=start(a);
  let opened;
  try {
    await until(f.started);
    assert.equal((await send(b,'test')).structuredContent.reason,'operation_busy');
  } finally {
    await f.unblock();
    opened=await opening;
  }
  assert.equal(opened.structuredContent.ready,true);
  assert.equal((await send(b,'test')).structuredContent.status,'waiting_for_user');
  assert.deepEqual(await f.seen(),['open','draft']);
});

test('SDK cancellation kills a stuck helper, remains responsive, and retains uncertain delivery', async t => {
  const f=await fixture(t), a=await f.connect(), b=await f.connect(1);
  const controller=new AbortController();
  const sending=send(a,'hang',{signal:controller.signal});
  const rejected=assert.rejects(sending);
  await until(f.started);
  const pid=Number(await readFile(f.pidFile,'utf8'));
  controller.abort();
  await rejected;
  await until(async () => !(await f.cli(['--reservation'])).operation_busy);
  assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
  const state=(await status(b)).structuredContent;
  assert.equal(state.reserved,true);
  assert.equal(state.phase,'delivery_unknown');
  assert.equal((await send(b,'test')).structuredContent.reason,'reserved');
});

test('EOF terminates active helper and leaves a recoverable reservation', async t => {
  const f=await fixture(t);
  const child=spawn(process.execPath,[join(f.installs[0],'dist','server.js')],{env:f.env,stdio:['pipe','pipe','pipe']});
  t.after(()=>child.kill('SIGKILL'));
  child.stderr.resume();
  let output='';
  child.stdout.on('data',chunk=>output+=chunk);
  const closed=new Promise(resolve=>child.once('close',resolve));
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}})+'\n');
  await until(()=>output.includes('"id":1'));
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'skydive_submit_task',arguments:{prompt:'hang'}}})+'\n');
  await until(f.started);
  const pid=Number(await readFile(f.pidFile,'utf8'));
  child.stdin.end();
  await Promise.race([closed,delay(4000).then(()=>{throw Error('server did not exit on EOF');})]);
  assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
  const state=await f.cli(['--reservation']);
  assert.equal(state.reserved,true);
  assert.equal(state.operation_busy,false);
  assert.equal(state.phase,'delivery_unknown');
  for(const line of output.trim().split('\n')) assert.equal(JSON.parse(line).jsonrpc,'2.0');
});

test('legacy reservations and corrupt metadata require explicit local recovery', async t => {
  const f=await fixture(t), client=await f.connect();
  await mkdir(join(f.installs[0],'.build','task-active'),{mode:0o700});
  assert.equal((await send(client,'test')).structuredContent.reason,'legacy_reservation');
  assert.equal((await start(client)).structuredContent.reason,'legacy_reservation');
  assert.equal((await f.cli(['--reservation'])).legacy_reserved,true);
  assert.equal((await f.cli(['--release-legacy'])).event,'reservation_released');
  await mkdir(join(f.state,'task-active'),{mode:0o700});
  const gate=join(f.state,'operation-active');
  await writeFile(gate,JSON.stringify({pid:process.pid,token:randomUUID()}),{mode:0o600});
  const publishing=(await status(client)).structuredContent;
  assert.equal(publishing.reserved,true);
  assert.equal(publishing.operation_busy,true);
  assert.equal(publishing.reservation_corrupt,undefined);
  await rm(gate);
  const broken=(await status(client)).structuredContent;
  assert.equal(broken.reservation_corrupt,true);
  assert.equal((await send(client,'test')).structuredContent.reason,'reserved');
  assert.equal((await f.cli(['--release-corrupt'])).event,'reservation_released');
  const task=(await send(client,'test')).structuredContent;
  assert.equal((await f.cli(['--release-corrupt'])).reason,'task_id_required');
  assert.equal((await status(client)).structuredContent.task_id,task.task_id);
});

test('idle check failure retains the exact reservation', async t => {
  const f=await fixture(t,{env:{TEST_NOT_IDLE:'1'}}), client=await f.connect();
  const task=(await send(client,'test')).structuredContent;
  const release=await f.cli(['--release',task.task_id]);
  assert.equal(release.reason,'panel_not_idle');
  assert.equal(release.task_id,task.task_id);
  assert.equal(release.reserved,true);
});
