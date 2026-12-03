import {spawnSync} from 'node:child_process';
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {root, safeFailure} from './tidb-migration.js';
import {runtimeEnv, checkRuntime, configHash} from './tidb-runtime.js';

try {
  const env = runtimeEnv(); await checkRuntime(env);
  console.log('Testing cloud authentication, session persistence, recipe rollback, favorites, private collections and calendar concurrency.');
  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1',
    'test/mysql.test.js', 'test/saved-collections.test.js', 'test/meal-plans.test.js'], {
    cwd: new URL('../', import.meta.url), stdio: 'inherit',
    env: {...process.env, ...env, RUN_MYSQL_TESTS: '1', NODE_ENV: 'test', MAIL_MODE: 'local'},
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Cloud runtime tests failed. The normal app has not been switched by this test command.');
  const folder = join(root, '.local-data/tidb'); mkdirSync(folder, {recursive: true});
  writeFileSync(join(folder, 'runtime-check.json'), JSON.stringify({passedAt: new Date().toISOString(), configHash: configHash(env), files: 3}, null, 2), {mode: 0o600});
  console.log('Restricted cloud runtime checks passed. Fixture accounts/content were cleaned up by the tests.');
} catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
