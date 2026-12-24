import assert from 'node:assert/strict';
import test from 'node:test';

const PERMANENT_ADMINS = ['anuukurothe@gmail.com', 'anujkurothe3027@gmail.com'];

function checkBootstrappedEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return PERMANENT_ADMINS.includes(clean);
}

test('permanently registered studio admin emails authorize case-insensitively and reject others', () => {
  assert.equal(checkBootstrappedEmail('anuukurothe@gmail.com'), true);
  assert.equal(checkBootstrappedEmail(' ANUUKUROTHE@GMAIL.COM '), true);
  assert.equal(checkBootstrappedEmail('anujkurothe3027@gmail.com'), true);
  assert.equal(checkBootstrappedEmail('other@gmail.com'), false);
  assert.equal(checkBootstrappedEmail(''), false);
  assert.equal(checkBootstrappedEmail(null), false);
});
