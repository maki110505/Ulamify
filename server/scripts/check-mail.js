import dotenv from 'dotenv';
import {readFileSync} from 'node:fs';
import {createMailer} from '../src/services/mail.js';
try {
  const base = dotenv.parse(readFileSync(new URL('../.env', import.meta.url)));
  const privateMail = dotenv.parse(readFileSync(new URL('../.env.email', import.meta.url)));
  const env = {...base, ...privateMail};
  if (env.MAIL_MODE !== 'brevo') throw new Error('Use MAIL_MODE=brevo in the private server/.env.email file.');
  await createMailer(env).sendTest({email: env.MAIL_FROM});
  console.log('Brevo accepted one delivery-test email addressed to your configured sender.');
  console.log('Check that inbox and Spam for “Ulamify email delivery test.” Provider acceptance does not confirm inbox arrival.');
} catch (error) {
  console.error(error.code ? 'Mail check failed. Review the private configuration and network connection.' : error.name === 'AbortError' || error.name === 'TimeoutError' ? 'Email provider timed out; check Brevo logs before sending again.' : error.message);
  process.exitCode = 1;
}
