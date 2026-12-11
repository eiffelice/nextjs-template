// Builds the Worker, prepares an empty local database and runs the browser tests against it.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { EOL } from 'node:os';
import { resolve } from 'node:path';
import process from 'node:process';

const random = () => randomBytes(32).toString('hex');
const root = resolve('.wrangler', 'e2e');
mkdirSync(root, { recursive: true });
const state = mkdtempSync(resolve(root, 'run-'));
const file = '.dev.vars.test';
try {
  writeFileSync(file, 'AUTH_PEPPER=' + random() + EOL + 'BOOTSTRAP_TOKEN=' + random() + EOL, { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const secret = /^BOOTSTRAP_TOKEN=([a-z0-9]{32,})\r?$/m.exec(readFileSync(file, 'utf8'))?.[1];
if (!secret) throw new Error('Configure a non-production BOOTSTRAP_TOKEN in .dev.vars.test');
const env = { ...process.env, APP_E2E_STATE: state, APP_E2E_BOOTSTRAP: secret };
const run = (script, args) => execFileSync(process.execPath, [script, ...args], { stdio: 'inherit', env });
run('node_modules/@opennextjs/cloudflare/dist/cli/index.js', ['build', '--config', 'wrangler.jsonc']);
run('node_modules/wrangler/bin/wrangler.js', ['d1', 'migrations', 'apply', 'DB', '--env', 'test', '--local', '--persist-to', state]);
run('node_modules/@playwright/test/cli.js', ['test', ...process.argv.slice(2)]);
