// Prepare a fresh copy of the template:  npm run setup -- my-new-website
import console from 'node:console';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { EOL } from 'node:os';
import process from 'node:process';

const name = process.argv[2];
const read = (file) => readFileSync(file, 'utf8');
const current = JSON.parse(read('package.json')).name;

if (name && name !== current) {
  if (!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(name)) {
    throw new Error('Use 3-40 characters: lowercase a-z, digits and hyphens, starting with a letter.');
  }
  // Only quoted project names are replaced: the package name and the Worker, D1 and R2 names.
  for (const file of ['package.json', 'package-lock.json', 'wrangler.jsonc']) {
    if (!existsSync(file)) continue;
    const text = read(file).replace(new RegExp('"' + current + '(-(?:local|test|staging|production))?"', 'g'), (_, suffix = '') => '"' + name + suffix + '"');
    writeFileSync(file, text);
  }
  console.log('Renamed the project: ' + current + ' -> ' + name);
}

if (existsSync('.dev.vars')) console.log('.dev.vars already exists, left unchanged.');
else {
  const secret = () => randomBytes(32).toString('hex');
  writeFileSync('.dev.vars', 'AUTH_PEPPER=' + secret() + EOL + 'BOOTSTRAP_TOKEN=' + secret() + EOL, { flag: 'wx', mode: 0o600 });
  console.log('Created .dev.vars with new random secrets. Use BOOTSTRAP_TOKEN from that file at /admin/setup.');
}

console.log(['', 'Next:', '  npm run db:migrate', '  npm run db:seed     (optional sample data)', '  npm run dev', '', 'Then edit src/config/site.ts and src/styles/theme.css.'].join(EOL));
