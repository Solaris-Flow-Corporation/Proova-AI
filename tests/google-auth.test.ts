import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { googleLoginMessage, postLoginPath, shouldRedirectGoogle } from '../src/lib/google-auth';

const domain = 'www.useproovaai.com.br';
const android = 'Mozilla/5.0 (Linux; Android 14) Chrome/133.0 Mobile Safari/537.36';

test('Chrome no Android usa a mesma aba com o domínio do Firebase Auth', () => {
  assert.equal(shouldRedirectGoogle(domain, domain, android), true);
  assert.equal(shouldRedirectGoogle(domain, domain, 'iPhone Safari'), true);
});

test('mantém o pop-up no desktop e em hosts diferentes do domínio do Auth', () => {
  assert.equal(shouldRedirectGoogle(domain, domain, 'Windows NT 10.0 Chrome/133.0'), false);
  assert.equal(shouldRedirectGoogle(domain, 'preview.vercel.app', android), false);
  assert.equal(shouldRedirectGoogle(undefined, domain, android), false);
});

test('interrupções do Google recebem uma mensagem de recuperação', () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/redirect-incomplete']) {
    assert.match(googleLoginMessage({ code }), /novamente/);
  }
});

test('assinante sem empresa vai para configuração sem depender da busca por convites', async () => {
  const db = {} as Firestore;
  const user = { uid: 'owner', email: 'owner@example.test' } as User;
  for (const membershipStatus of ['starter', 'gold', 'enterprise']) {
    assert.equal(await postLoginPath(db, user, false, { membershipStatus }), '/settings?aba=empresa');
  }
  assert.equal(await postLoginPath(db, user, true, { membershipStatus: 'base' }), '/pricing');
});
