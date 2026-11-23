import {mkdir, writeFile, readFile, unlink} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('This portable setup is for Windows x64. See the Mailpit installation docs for other systems.');
const directory = fileURLToPath(new URL('../../.local-tools/mailpit/', import.meta.url));
await mkdir(directory, {recursive: true});
const archive = join(directory, 'mailpit.zip');
// Official release pinned with the SHA-256 digest published by GitHub's release API.
const response = await fetch('https://github.com/axllent/mailpit/releases/download/v1.34.0/mailpit-windows-amd64.zip');
if (!response.ok) throw new Error('Mailpit download failed: HTTP ' + response.status);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== '8f080d41374bf22686606374a0a483c8563c1bf29ae078179792392ff8c911d7') throw new Error('Mailpit checksum did not match. Nothing was executed.');
await writeFile(archive, bytes);
// Use .NET directly so PowerShell's script execution policy need not be changed.
const extract = `Add-Type -AssemblyName System.IO.Compression.FileSystem
$mailZip = [System.IO.Compression.ZipFile]::OpenRead($env:ULAMIFY_MAIL_ARCHIVE)
try {
  $entry = $mailZip.GetEntry('mailpit.exe')
  if (!$entry) { throw 'Expected Mailpit executable not found.' }
  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, [System.IO.Path]::Combine($env:ULAMIFY_MAIL_DIRECTORY, 'mailpit.exe'), $true)
} finally { $mailZip.Dispose() }`;
const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', extract], {stdio: 'inherit', windowsHide: true, env: {...process.env, ULAMIFY_MAIL_ARCHIVE: archive, ULAMIFY_MAIL_DIRECTORY: directory}});
if (result.error || result.status !== 0) throw new Error('Could not extract Mailpit. Check the PowerShell output.');
await readFile(join(directory, 'mailpit.exe')); // Verify the expected binary exists before removing the archive.
await unlink(archive);
console.log('Portable Mailpit ready. It is ignored by Git. Start development with npm.cmd run dev.');
