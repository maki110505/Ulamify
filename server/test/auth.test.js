import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/middleware/auth.js';

test('shared authorization checks reject members on admin routes and nonowners on edits', async () => {
  const {requireAdmin, requireOwner} = createAuth({});
  assert.throws(() => requireAdmin({user: {role: 'user'}}, {}, () => {}), {status: 403});
  let allowed = false;
  requireAdmin({user: {role: 'admin'}}, {}, () => {allowed = true;});
  assert.equal(allowed, true);
  const checkOwner = requireOwner(async () => 'owner');
  await assert.rejects(checkOwner({user: {id: 'other'}}, {}, () => {}), {status: 403});
  await assert.rejects(checkOwner({}, {}, () => {}), {status: 401});
  allowed = false;
  await checkOwner({user: {id: 'owner'}}, {}, () => {allowed = true;});
  assert.equal(allowed, true);
});
