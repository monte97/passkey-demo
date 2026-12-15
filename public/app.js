const { startRegistration, startAuthentication, browserSupportsWebAuthn } = SimpleWebAuthnBrowser;
const $ = (id) => document.getElementById(id);
const status = (text) => { $('status').textContent = text; };

async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

async function refresh() {
  const { user, passkeys } = await (await fetch('/api/me')).json();
  $('anonymous').hidden = Boolean(user);
  $('logged').hidden = !user;
  if (!user) return;
  $('who').textContent = user.username;
  $('passkeys').innerHTML = passkeys
    .map((p) => `<li>${p.id.slice(0, 12)}… ${p.backedUp ? 'sincronizzata' : 'solo su questo dispositivo'}</li>`)
    .join('');
}

$('login-demo').onclick = async () => {
  await post('/api/demo-login', { username: $('username').value });
  status('Entrato senza passkey');
  refresh();
};

$('add-passkey').onclick = async () => {
  try {
    const optionsJSON = await post('/api/passkeys/register/options');
    const response = await startRegistration({ optionsJSON }); // navigator.credentials.create()
    await post('/api/passkeys/register/verify', response);
    status('Passkey aggiunta');
  } catch (err) {
    // InvalidStateError: su questo dispositivo c'è già una passkey per l'account
    status(err.name === 'InvalidStateError' ? 'Questo dispositivo ha già una passkey' : `Errore: ${err.message}`);
  }
  refresh();
};

$('login-passkey').onclick = async () => {
  try {
    const optionsJSON = await post('/api/passkeys/login/options');
    const response = await startAuthentication({ optionsJSON }); // navigator.credentials.get()
    const { username } = await post('/api/passkeys/login/verify', response);
    status(`Entrato con la passkey come ${username}`);
  } catch (err) {
    // NotAllowedError: l'utente ha annullato, o non c'è una passkey per questo sito
    status(err.name === 'NotAllowedError' ? 'Passkey annullata o non trovata' : `Errore: ${err.message}`);
  }
  refresh();
};

$('logout').onclick = async () => {
  await post('/api/logout');
  status('');
  refresh();
};

if (!browserSupportsWebAuthn()) $('login-passkey').hidden = true;
refresh();
