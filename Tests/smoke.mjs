import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
const c = new Client({name:'smoke',version:'1'});
await c.connect(new StdioClientTransport({
  command:process.execPath,args:[fileURLToPath(new URL('../dist/server.js',import.meta.url))],
  env:{SKYDIVE_AUTO:process.env.SKYDIVE_AUTO ?? '0',
    ...(process.env.SKYDIVE_STATE_DIR ? {SKYDIVE_STATE_DIR:process.env.SKYDIVE_STATE_DIR} : {})}
}));
try {
  const r = await c.callTool({name:'skydive_health_check',arguments:{}});
  console.log(r.structuredContent);
  if(r.isError) process.exitCode=1;
} finally { await c.close(); }
