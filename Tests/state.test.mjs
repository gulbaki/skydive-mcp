import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {StateStore,stateDirectory} from '../dist/state.js';

async function fixture(t) {
  const root=await mkdtemp(join(tmpdir(),'skydive-state-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new StateStore(join(root,'state'),join(root,'legacy'));
  await store.init();
  return {root,store};
}
async function deadPid() {
  const child=spawn(process.execPath,['-e',''],{stdio:'ignore'});
  const pid=child.pid;
  await new Promise(resolve=>child.once('close',resolve));
  return pid;
}

test('state refuses nonprivate directories, symlinks and relative overrides',async t=>{
  const {root}=await fixture(t);
  assert.throws(()=>stateDirectory({SKYDIVE_STATE_DIR:'relative'}),/state_directory_not_absolute/);
  for (const path of [root+'/.', root+'/../state', root+'\0']) {
    assert.throws(()=>stateDirectory({SKYDIVE_STATE_DIR:path}),/state_directory_unsafe/);
    assert.throws(()=>new StateStore(path,join(root,'legacy')),/state_directory_unsafe/);
  }
  const unsafe=join(root,'unsafe');await mkdir(unsafe,{mode:0o755});
  await assert.rejects(new StateStore(unsafe,join(root,'legacy')).init(),/state_directory_unsafe/);
  const target=join(root,'target');await mkdir(target,{mode:0o700});
  assert.equal(stateDirectory({SKYDIVE_STATE_DIR:target+'///'}),target);
  const linked=join(root,'linked');await symlink(target,linked);
  await assert.rejects(new StateStore(linked,join(root,'legacy')).init(),/state_directory_unsafe/);
  await assert.rejects(new StateStore(linked+'/',join(root,'legacy')).init(),/state_directory_unsafe/);
});

test('explicit gate recovery refuses a live owner, verifies idle for a dead owner, and retains task metadata',async t=>{
  const {store}=await fixture(t);
  const task=await store.mutate(()=>store.createReservation());
  const path=join(store.directory,'operation-active');
  await writeFile(path,JSON.stringify({pid:process.pid,token:randomUUID()}),{mode:0o600});
  let checked=0;
  await assert.rejects(store.recoverOperation(async()=>{checked++;}),/operation_owner_alive/);
  assert.equal(checked,0);
  assert.equal(await store.operationBusy(),true);
  const owner={pid:await deadPid(),token:randomUUID()};
  await writeFile(path,JSON.stringify(owner),{mode:0o600});
  await assert.rejects(store.recoverOperation(async()=>{throw Error('not idle');}),/not idle/);
  assert.equal(await store.operationBusy(),true);
  await store.recoverOperation(async()=>{checked++;});
  assert.equal(await store.operationBusy(),false);
  assert.equal(checked,1);
  assert.equal((await store.reservation()).metadata.task_id,task.task_id);
});

test('mutation gate has a complete immutable owner record before an operation runs',async t=>{
  const {store}=await fixture(t);
  await store.mutate(async()=>{
    const owner=JSON.parse(await readFile(join(store.directory,'operation-active'),'utf8'));
    assert.equal(owner.pid,process.pid);
    assert.ok(owner.token);
    await assert.rejects(store.mutate(async()=>{}),/operation_busy/);
    await assert.rejects(store.recoverOperation(async()=>{}),/operation_owner_alive/);
  });
  assert.equal(await store.operationBusy(),false);
});

test('corrupt metadata cannot follow a symlink during local release',async t=>{
  const {root,store}=await fixture(t);
  const outside=join(root,'keep.json');await writeFile(outside,'user data',{mode:0o600});
  await mkdir(store.taskPath,{mode:0o700});
  await symlink(outside,join(store.taskPath,'task.json'));
  assert.equal((await store.reservation()).corrupt,true);
  await assert.rejects(store.mutate(()=>store.releaseCorrupt()),/state_file_unsafe/);
  assert.equal(await readFile(outside,'utf8'),'user data');
});
