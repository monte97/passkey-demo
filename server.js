import express from 'express';
import session from 'express-session';
import { randomBytes } from 'node:crypto';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import * as db from './db.js';

const RP_ID = process.env.RP_ID ?? 'localhost';
const RP_NAME = 'Mio Negozio';
const ORIGIN = process.env.ORIGIN ?? 'http://localhost:3000';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use('/vendor', express.static('node_modules/@simplewebauthn/browser/dist/bundle'));
app.use(session({
  secret: process.env.SESSION_SECRET ?? randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax' },
}));

// La challenge vive nella sessione: una per cerimonia, letta una volta sola.
function saveChallenge(req, challenge) {
  req.session.challenge = { value: challenge, expiresAt: Date.now() + CHALLENGE_TTL_MS };
}

function takeChallenge(req) {
  const challenge = req.session.challenge;
  delete req.session.challenge; // cancellata alla lettura: niente replay
  if (!challenge || Date.now() > challenge.expiresAt) return null;
  return challenge.value;
}

function requireLogin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Devi essere entrato' });
  next();
}

// Il login che c'era già (password, link via email...). Qui basta un nome.
app.post('/api/demo-login', (req, res) => {
  const username = String(req.body.username ?? '').trim();
  if (!username) return res.status(400).json({ error: 'Nome mancante' });
  const user = db.findOrCreateUser(username);
  req.session.userId = user.id;
  res.json({ username: user.username });
});

// --- Aggiungere una passkey (registration) ---

app.post('/api/passkeys/register/options', requireLogin, async (req, res) => {
  const user = db.getUser(req.session.userId);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: user.username,
    userID: user.webauthnId, // byte casuali, mai l'email
    attestationType: 'none',
    excludeCredentials: db.credentialsOf(user.id).map((c) => ({ id: c.id, transports: c.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  saveChallenge(req, options.challenge);
  res.json(options);
});

app.post('/api/passkeys/register/verify', requireLogin, async (req, res) => {
  const expectedChallenge = takeChallenge(req);
  if (!expectedChallenge) return res.status(400).json({ error: 'Challenge scaduta o già usata' });

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: req.body,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: true,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  if (!verification.verified) return res.status(400).json({ error: 'Registrazione non valida' });

  const { credential, credentialBackedUp } = verification.registrationInfo;
  // La specifica chiede di rifiutare un ID già registrato: altrimenti sovrascrivi la passkey di un altro
  if (db.getCredential(credential.id)) return res.status(400).json({ error: 'Passkey già registrata' });
  db.saveCredential({
    id: credential.id,
    publicKey: credential.publicKey,
    counter: credential.counter,
    transports: credential.transports,
    userId: req.session.userId,
    backedUp: credentialBackedUp,
  });
  res.json({ verified: true });
});

// --- Entrare con la passkey (authentication) ---

app.post('/api/passkeys/login/options', async (req, res) => {
  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    allowCredentials: [], // passkey discoverable: l'utente non dice chi è
    userVerification: 'required',
  });
  saveChallenge(req, options.challenge);
  res.json(options);
});

app.post('/api/passkeys/login/verify', async (req, res) => {
  const expectedChallenge = takeChallenge(req);
  if (!expectedChallenge) return res.status(400).json({ error: 'Challenge scaduta o già usata' });

  const stored = db.getCredential(req.body.id);
  if (!stored) return res.status(400).json({ error: 'Passkey sconosciuta' });

  const user = db.getUser(stored.userId);
  const userHandle = req.body.response.userHandle;
  if (userHandle !== isoBase64URL.fromBuffer(user.webauthnId)) {
    return res.status(400).json({ error: 'La passkey non appartiene a questo utente' });
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: req.body,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      credential: { id: stored.id, publicKey: stored.publicKey, counter: stored.counter, transports: stored.transports },
      requireUserVerification: true,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  if (!verification.verified) return res.status(400).json({ error: 'Firma non valida' });

  // La passkey è valida. Il resto sono controlli tuoi.
  if (!user.active) return res.status(403).json({ error: 'Utente disattivato' });

  db.updateCredential(stored.id, { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() });
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Sessione non creata' });
    req.session.userId = user.id;
    res.json({ verified: true, username: user.username });
  });
});

// --- Sessione ---

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = db.getUser(req.session.userId);
  const passkeys = db.credentialsOf(user.id).map(({ id, backedUp, createdAt, lastUsedAt }) => ({ id, backedUp, createdAt, lastUsedAt }));
  res.json({ user: { username: user.username }, passkeys });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

const port = Number(new URL(ORIGIN).port || 3000);
app.listen(port, () => console.log(`Passkey demo su ${ORIGIN}`));
