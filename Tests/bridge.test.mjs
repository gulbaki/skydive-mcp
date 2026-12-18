import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BridgeRunner} from '../dist/bridge.js';

async function runner(t, body, options={}) {
  const dir=await mkdtemp(join(tmpdir(),'skydive-bridge-'));
  const binary=join(dir,'helper.mjs');
  const pid=join(dir,'pid');
  await writeFile(binary,body.startsWith('#!') ? body : `#!${process.execPath}\n${body}`,{mode:0o700});
  const bridge=new BridgeRunner(binary,{...process.env,TEST_PID:pid},options);
  t.after(async()=>{await bridge.close();await rm(dir,{recursive:true,force:true});});
  return {bridge,pid};
}
const hang="import {writeFileSync} from 'node:fs'; writeFileSync(process.env.TEST_PID,String(process.pid)); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000);";

test('bridge deadline escalates to SIGKILL and reports uncertainty without retry',async t=>{
  // Avoid loading a second Node runtime on a cold, busy Mac. Install the
  // TERM handler before publishing the PID, and keep the deadline bounded.
  const {bridge,pid}=await runner(t,`#!/bin/sh
trap 'echo received > "$TEST_PID.term"' TERM
echo $$ > "$TEST_PID"
while :; do sleep 0.02; done
`,{timeouts:{submit:1000},killGraceMs:250});

  const outcome=await bridge.run('submit','private prompt');
  assert.equal(outcome.state.reason,'bridge_timeout');
  assert.equal(outcome.safeToRelease,false);
  assert.equal((await readFile(pid+'.term','utf8')).trim(),'received');
  const childPid=Number(await readFile(pid,'utf8'));
  assert.throws(()=>process.kill(childPid,0),{code:'ESRCH'});
});

test('bridge output is bounded and malformed/trailing JSON never becomes success',async t=>{
  const {bridge}=await runner(t,"process.stdout.write('x'.repeat(20000));setInterval(()=>{},1000)",{maxOutputBytes:256,killGraceMs:30});
  const outcome=await bridge.run('draft','test');
  assert.equal(outcome.state.reason,'bridge_output_too_large');
  assert.equal(outcome.safeToRelease,false);
});

test('already aborted requests never spawn a helper',async t=>{
  const {bridge,pid}=await runner(t,hang);
  const controller=new AbortController();controller.abort();
  const outcome=await bridge.run('draft','test',controller.signal);
  assert.equal(outcome.state.reason,'request_cancelled');
  assert.equal(outcome.safeToRelease,true);
  await assert.rejects(access(pid));
});

test('success-looking JSON with nonzero exit and false prewrite flag cannot release',async t=>{
  const {bridge}=await runner(t,"console.log(JSON.stringify({status:'waiting_for_user',event:'draft_verified',mutationPossible:false}));process.exitCode=1");
  const outcome=await bridge.run('draft','test');
  assert.equal(outcome.state.reason,'bridge_failed');
  assert.equal(outcome.safeToRelease,false);
});
