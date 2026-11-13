import { spawnSync } from 'node:child_process';

// Enable every database test without PowerShell environment-variable syntax.
const result = spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], {
  stdio: 'inherit', env: {...process.env, RUN_MYSQL_TESTS: '1', NODE_ENV: 'test'},
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
