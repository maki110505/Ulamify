import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAppOrigin, createMailer} from '../src/services/mail.js';

test('recovery configuration rejects untrusted origins and insecure production mail', () => {
  for (const url of ['https://user:pass@example.com', 'https://example.com/path', 'https://example.com/?next=evil', 'http://example.com', 'javascript:alert(1)']) assert.throws(() => publicAppOrigin({PUBLIC_APP_URL: url}));
  assert.throws(() => publicAppOrigin({NODE_ENV: 'production', PUBLIC_APP_URL: 'http://localhost:5173'}));
  assert.equal(publicAppOrigin({PUBLIC_APP_URL: 'https://ulamify.example'}), 'https://ulamify.example');
  assert.throws(() => createMailer({NODE_ENV: 'production', MAIL_MODE: 'local'}));
  assert.throws(() => createMailer({MAIL_MODE: 'local', SMTP_HOST: 'external.example'}));
});
// The former password-reset-link regression was replaced by reset-only code and
// signup-confirmation coverage in email-auth.test.js.
