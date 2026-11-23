import {existsSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

const executable = fileURLToPath(new URL('../../.local-tools/mailpit/mailpit.exe', import.meta.url));
if (!existsSync(executable)) throw new Error('Run npm.cmd run mail:setup -w server once to install the portable local email inbox.');
const directory = fileURLToPath(new URL('../../.local-data/', import.meta.url));
mkdirSync(directory, {recursive: true});
const child = spawn(executable, ['--listen', '127.0.0.1:8025', '--smtp', '127.0.0.1:1025', '--allowed-hosts', '127.0.0.1,localhost,127.0.0.1:8025,localhost:8025', '--database', directory + 'mailpit.sqlite', '--max', '100', '--max-age', '1d', '--disable-version-check', '--block-remote-css-and-fonts'], {stdio: 'inherit', windowsHide: true});
child.on('error', () => {console.error('Could not start the local inbox. Run mail:setup again.'); process.exitCode = 1;});
child.on('exit', code => {process.exitCode = code ?? 0;});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill());
