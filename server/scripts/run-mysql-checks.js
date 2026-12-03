import { spawnSync } from 'node:child_process';
import {readdirSync} from 'node:fs';

// Enable every database test without PowerShell environment-variable syntax.
const unit = process.argv.includes('--unit');
const args = process.argv.slice(2).filter(argument => argument !== '--unit');
// Explicit files keep Node from discovering operational scripts named test-*.js.
if (!args.some(argument => argument.endsWith('.test.js'))) args.push(...readdirSync(new URL('../test/', import.meta.url)).filter(name => name.endsWith('.test.js')).map(name => 'test/' + name));
const result = spawnSync(process.execPath, ['--test', ...args], {
  stdio: 'inherit', env: {...process.env, RUN_MYSQL_TESTS: unit ? '0' : '1', NODE_ENV: 'test'},
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
