import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, chmod, copyFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const harness = resolve('.build/native-harness');
const options = { skip: process.platform !== 'darwin', timeout: 10000 };

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'skydive-native-'));
  const children = [];
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        await once(child, 'close');
      }
    }
    await rm(directory, { recursive: true, force: true });
  });
  function start(action, state = join(directory, 'state'), binary = harness) {
    const child = spawn(binary, [action], {
      env: { ...process.env, SKYDIVE_STATE_DIR: state }, stdio: ['pipe', 'pipe', 'pipe']
    });
    children.push(child);
    let output = '';
    child.stdout.setEncoding('utf8').on('data', data => output += data);
    child.stdin.on('error', () => {});
    child.stderr.resume();
    const done = once(child, 'close').then(([code]) => ({ code, value: JSON.parse(output) }));
    return { child, done };
  }
  return { directory, start };
}

test('native lock excludes different executable copies sharing one state directory', options, async t => {
  const { directory, start } = await fixture(t);
  const copy = join(directory, 'another-installation');
  await copyFile(harness, copy);
  await chmod(copy, 0o700);
  const first = start('lock');
  const [message] = await once(first.child.stdout, 'data');
  assert.equal(JSON.parse(message).event, 'locked');
  const second = start('lock', join(directory, 'state'), copy);
  second.child.stdin.end('release');
  assert.deepEqual(await second.done, { code: 1, value: { reason: 'busy' } });
  first.child.stdin.end('release');
  assert.equal((await first.done).code, 0);
  const third = start('lock');
  third.child.stdin.end('release');
  assert.equal((await third.done).value.event, 'locked');
});

test('native state and lock reject unsafe permissions and symlinks without chmod', options, async t => {
  const { directory, start } = await fixture(t);
  const unsafe = join(directory, 'unsafe');
  await mkdir(unsafe, { mode: 0o755 });
  await chmod(unsafe, 0o755);
  const permission = start('lock', unsafe);
  permission.child.stdin.end();
  assert.equal((await permission.done).value.reason, 'state_directory_unsafe');
  assert.equal((await stat(unsafe)).mode & 0o777, 0o755);
  const safe = join(directory, 'private');
  await mkdir(safe, { mode: 0o700 });
  const linked = join(directory, 'linked');
  await symlink(safe, linked);
  const link = start('lock', linked + '/');
  link.child.stdin.end();
  assert.equal((await link.done).value.reason, 'state_directory_unsafe');
  const target = join(directory, 'target');
  await writeFile(target, '', { mode: 0o600 });
  await symlink(target, join(safe, 'bridge.lock'));
  const lockLink = start('lock', safe);
  lockLink.child.stdin.end();
  assert.equal((await lockLink.done).value.reason, 'bridge_lock_unavailable');
});

test('native stdin accepts fragmented UTF-8 and rejects oversized input before EOF', options, async t => {
  const { start } = await fixture(t);
  const text = Buffer.from('Türkçe 👨‍👩‍👧‍👦');
  const valid = start('read');
  valid.child.stdin.write(text.subarray(0, 2));
  valid.child.stdin.end(text.subarray(2));
  assert.deepEqual(await valid.done, { code: 0, value: { event: 'valid_input' } });
  const large = start('read');
  // Leave stdin open. The byte limit must terminate the read without waiting for EOF.
  large.child.stdin.write(Buffer.alloc(2001, 0x61));
  assert.deepEqual(await large.done, { code: 1, value: { reason: 'invalid_input' } });
});
