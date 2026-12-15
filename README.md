# Passkey demo

Aggiungere le passkey a un login che esiste già, con Node, Express e [SimpleWebAuthn](https://simplewebauthn.dev/).

- `server.js`: le quattro rotte WebAuthn (opzioni e verifica, per aggiungere una passkey e per entrare)
- `db.js`: utenti e passkey in memoria, si svuotano a ogni riavvio
- `public/`: la pagina, con `@simplewebauthn/browser`
- `tests/`: Playwright con l'authenticator virtuale di Chrome, niente impronta vera

## Avvio

```bash
npm install
npm start          # http://localhost:3000
```

Su `localhost` le passkey funzionano anche senza HTTPS. Per un'altra porta: `ORIGIN=http://localhost:3100 npm start`.

1. Scrivi un nome ed entra senza passkey: è il login che avevi già.
2. Aggiungi una passkey.
3. Esci ed entra con la passkey.

## Test

```bash
npx playwright install chromium
npm test
```

Il test del login senza passkey dura circa un minuto: aspetta che il browser chiuda la cerimonia allo scadere del timeout.
