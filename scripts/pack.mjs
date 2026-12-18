import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

if (process.platform !== 'darwin') throw Error('Build the universal binary on macOS');
const { version, license, engines, dependencies } = JSON.parse(readFileSync('package.json'));
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' });
mkdirSync('.build', {recursive:true});
const stage = mkdtempSync('.build/package-');
try {
  mkdirSync(stage + '/dist');
  mkdirSync(stage + '/.build');
  const binary = stage + '/.build/skydive';
  const cpu = ['arm64', 'x64'];
  const slices = ['arm64', 'x86_64'].map(arch => {
    const out = stage + '/' + arch;
    run('swiftc', '-target', arch + '-apple-macosx14.0', '-module-cache-path', '.build/cache',
      '-file-prefix-map', process.cwd() + '=.', '-O', 'main.swift', 'Policy.swift',
      'Submission.swift', 'Startup.swift', 'LocalState.swift', '-o', out);
    return out;
  });
  run('lipo', '-create', ...slices, '-output', binary);
  for (const file of slices) rmSync(file);
  run('codesign', '--force', '--sign', '-', '--identifier', 'com.github.gulbaki.skydive-mcp', binary);
  run('codesign', '--verify', '--strict', '--all-architectures', binary);
  const archs = execFileSync('lipo', ['-archs', binary], {encoding:'utf8'}).trim().split(/\s+/);
  if (!archs.includes('arm64') || !archs.includes('x86_64')) throw Error('Missing Swift slice');
  for (const file of ['dist/server.js', 'dist/bridge.js', 'dist/state.js', 'LICENSE', 'README.md', 'README_TR.md'])
    copyFileSync(file, stage + '/' + file);
  chmodSync(stage + '/dist/server.js', 0o755);
  chmodSync(binary, 0o755);
  writeFileSync(stage + '/package.json', JSON.stringify({
    name: '@gulbaki/skydive-mcp', version, license, type: 'module',
    description: 'Local MCP server for supervised Skydive requests on macOS',
    repository: {type:'git', url:'git+https://github.com/gulbaki/skydive-mcp.git'},
    os: ['darwin'], cpu, engines, dependencies, bin: {'skydive-mcp':'dist/server.js'},
    files: ['dist', '.build/skydive', 'README_TR.md']
  }, null, 2));
  execFileSync('npm', ['pack', '--ignore-scripts', '--pack-destination', resolve('.build')],
    { cwd: stage, stdio: 'inherit' });
} finally {
  rmSync(stage, { recursive:true, force:true });
}
