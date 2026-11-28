import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {errorHandler} from '../src/middleware/errors.js';
import {readdir, readFile} from 'node:fs/promises';
import {translateMessage, fieldMessageLanguage} from '../../client/src/lib/formLanguage.js';
import {translateUi} from '../../client/src/lib/messages.js';
import {ingredientLanguage, ingredientLabel} from '../../client/src/lib/ingredientLabels.js';

test('validation errors expose translation metadata without rejected inputs', () => {
  const input = {password: 'private-value', email: 'private-invalid-email'};
  const parsed = z.object({password: z.string().min(20), email: z.email()}).safeParse(input);
  let status; let body;
  const response = {status(value) {status = value; return this;}, json(value) {body = value;}};
  errorHandler(parsed.error, {method: 'POST', path: '/api/auth/register'}, response, () => assert.fail('unexpected next'));
  assert.equal(status, 400);
  assert.equal(body.error.fields[0].validation.code, 'too_small');
  assert.equal(body.error.fields[0].validation.minimum, 20);
  assert.equal(body.error.fields[1].validation.format, 'email');
  for (const value of Object.values(input)) assert.equal(JSON.stringify(body).includes(value), false);
});

test('public static API errors and seeded ingredients have Filipino wording', async () => {
  const files = await readdir(new URL('../src/', import.meta.url), {recursive: true});
  for (const file of files.filter(file => file.endsWith('.js'))) {
    const source = await readFile(new URL('../src/' + file.replaceAll('\\', '/'), import.meta.url), 'utf8');
    for (const match of source.matchAll(/new HttpError\(\d+, '([^']+)'/g)) {
      assert.notEqual(translateMessage(match[1], 'fil'), match[1], `Missing API error translation: ${match[1]}`);
    }
  }
  const seed = await readFile(new URL('../database/seed.sql', import.meta.url), 'utf8');
  const names = seed.split('INSERT INTO ingredients (name)')[1].split(';')[0];
  for (const [, name] of names.matchAll(/\('([^']+)'\)/g)) {
    assert.equal(ingredientLanguage(name, 'fil'), 'fil', `Missing ingredient label: ${name}`);
  }
  assert.equal(translateUi('Original recipe · {language}', 'fil', {language: '$&'}), 'Orihinal na recipe · $&');
  assert.equal(translateMessage('Unexpected future error', 'fil'), 'Unexpected future error');
  assert.equal(fieldMessageLanguage({message: 'Unexpected future error', validation: {code: 'custom'}}, 'fil'), 'en');
  for (const key of ['constructor', '__proto__', 'toString']) {
    assert.equal(translateMessage(key, 'fil'), key);
    assert.equal(translateUi(key, 'fil'), key);
    assert.equal(ingredientLabel(key, 'fil'), key);
  }
  assert.equal(translateUi('{constructor}', 'fil'), '{constructor}');
});
