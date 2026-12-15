import { test, expect } from '@playwright/test';

// Un authenticator finto dentro Chrome: crea e usa passkey senza impronta vera.
async function addVirtualAuthenticator(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

async function addPasskeyAs(page, username) {
  await page.fill('#username', username);
  await page.click('#login-demo');
  await page.click('#add-passkey');
  await expect(page.locator('#status')).toHaveText('Passkey aggiunta');
}

test('aggiungo una passkey, esco e rientro con la passkey', async ({ page }) => {
  await addVirtualAuthenticator(page);
  await page.goto('/');
  await addPasskeyAs(page, 'anna');
  await expect(page.locator('#passkeys li')).toHaveCount(1);

  await page.click('#logout');
  await page.click('#login-passkey');
  await expect(page.locator('#status')).toHaveText('Entrato con la passkey come anna');
  await expect(page.locator('#who')).toHaveText('anna');
});

test('una seconda passkey sullo stesso dispositivo viene rifiutata', async ({ page }) => {
  await addVirtualAuthenticator(page);
  await page.goto('/');
  await addPasskeyAs(page, 'bruno');
  await page.click('#add-passkey');
  await expect(page.locator('#status')).toHaveText('Questo dispositivo ha già una passkey');
});

test('senza passkey sul dispositivo il login con passkey fallisce', async ({ page }) => {
  const { cdp, authenticatorId } = await addVirtualAuthenticator(page);
  await cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: false });
  await page.goto('/');
  await page.click('#login-passkey');
  // Nessuno conferma: il browser chiude la cerimonia con NotAllowedError allo scadere del timeout
  await expect(page.locator('#status')).toHaveText('Passkey annullata o non trovata', { timeout: 70_000 });
});

test('una risposta di login non si può rigiocare', async ({ page }) => {
  await addVirtualAuthenticator(page);
  await page.goto('/');
  await addPasskeyAs(page, 'carla');
  await page.click('#logout');

  // Intercetto la risposta firmata mentre parte verso il server
  const [request] = await Promise.all([
    page.waitForRequest('**/api/passkeys/login/verify'),
    page.click('#login-passkey'),
  ]);
  await expect(page.locator('#who')).toHaveText('carla');

  const replay = await page.request.post('/api/passkeys/login/verify', { data: request.postDataJSON() });
  expect(replay.status()).toBe(400);
  expect((await replay.json()).error).toBe('Challenge scaduta o già usata');
});
