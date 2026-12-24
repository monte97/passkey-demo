# Passkey demo

Come aggiungere le passkey a un'applicazione che ha già il suo login, con Node.js, Express e [SimpleWebAuthn](https://simplewebauthn.dev/) 14.

Il login di partenza resta com'è: chi vuole aggiunge una passkey all'account, chi non la vuole continua come prima. La demo mostra le quattro rotte WebAuthn e i controlli che il server deve fare, senza database e senza dipendenze in più.

## Avvio

Serve Node.js 22 o successivo.

```bash
git clone https://github.com/monte97/passkey-demo.git
cd passkey-demo
npm install
npm start
```

Poi apri http://localhost:3000.

Le passkey funzionano solo su pagine in HTTPS, ma i browser considerano sicuro anche `localhost` in HTTP: per questo la demo gira in locale senza certificati.

## Provarla

1. Scrivi un nome e premi **Entra senza passkey**. È il login che hai già: nella demo basta un nome, in un'app vera sarebbe la password o un link via email.
2. Premi **Aggiungi una passkey** e conferma con impronta, viso o PIN.
3. Premi **Esci**, poi **Entra con una passkey**: il browser ti propone la passkey appena creata, senza chiederti il nome.

Se non hai un dispositivo con le passkey, puoi usare quello virtuale di Chrome: DevTools, menu ⋮ → **More tools** → **WebAuthn**, spunta **Enable virtual authenticator environment** e aggiungi un authenticator con **Supports resident keys** e **Supports user verification** attivi.

## Cosa c'è dentro

| File | Cosa fa |
|------|---------|
| `server.js` | Le rotte: login della demo, opzioni e verifica per aggiungere una passkey, opzioni e verifica per entrare |
| `db.js` | Utenti e passkey in memoria, si svuotano a ogni riavvio. In un'app vera sono una tabella delle passkey e un campo in più sull'utente |
| `public/` | La pagina, che usa `@simplewebauthn/browser` |
| `tests/` | Playwright con l'authenticator virtuale di Chrome: le passkey si creano e si usano senza impronta vera |

Le rotte delle passkey:

| Rotta | Chi può chiamarla | Cosa fa |
|-------|-------------------|---------|
| `POST /api/passkeys/register/options` | solo un utente già entrato | Genera la challenge e le opzioni per creare una passkey |
| `POST /api/passkeys/register/verify` | solo un utente già entrato | Verifica la risposta e salva la chiave pubblica |
| `POST /api/passkeys/login/options` | chiunque | Genera la challenge, con la lista delle passkey ammesse vuota |
| `POST /api/passkeys/login/verify` | chiunque | Verifica la firma e apre una sessione nuova |

## I controlli del server

Al login, la verifica segue quest'ordine:

1. la challenge esiste, non è scaduta (5 minuti) e viene cancellata appena letta, così una risposta non si può rimandare;
2. l'ID della passkey è registrato;
3. lo user handle della risposta corrisponde a quello dell'utente a cui la passkey è legata;
4. la firma è valida per challenge, origine, RP ID e flag di sblocco (UV), controllati da SimpleWebAuthn;
5. l'utente è ancora attivo.

Solo allora la sessione viene rigenerata e l'utente entra. All'aggiunta, il server rifiuta anche un ID di passkey già registrato.

## Test

```bash
npx playwright install chromium
npm test
```

I test aprono Chrome con un authenticator virtuale, aggiungono una passkey, escono e rientrano. Controllano anche che una seconda passkey sullo stesso dispositivo venga rifiutata e che una risposta di login non si possa rimandare. Il test del login senza passkey dura circa un minuto: aspetta che il browser chiuda la cerimonia allo scadere del timeout.

Gli stessi test girano a ogni push con GitHub Actions, vedi `.github/workflows/test.yml`.

## Configurazione

| Variabile | Default | A cosa serve |
|-----------|---------|--------------|
| `ORIGIN` | `http://localhost:3000` | Indirizzo esatto della pagina, con schema e porta. La porta del server si ricava da qui |
| `RP_ID` | `localhost` | Dominio a cui sono legate le passkey. Dopo, non si cambia più |
| `SESSION_SECRET` | generato a ogni avvio | Chiave per firmare il cookie di sessione |

Per esempio, su un'altra porta:

```bash
ORIGIN=http://localhost:3100 npm start
```

## Prima di portarla in produzione

La demo tiene tutto il minimo indispensabile. In un'applicazione vera servono anche:

- HTTPS, e un RP ID scelto con cura per ogni ambiente: mai un suffisso pubblico come `vercel.app`;
- un database al posto delle mappe in memoria, con l'ID della passkey indicizzato;
- uno store di sessione condiviso, per esempio Redis, se il server ha più istanze;
- il cookie con `secure: true` e, dietro un proxy, `app.set('trust proxy', 1)`;
- un rate limit sulla rotta che genera le opzioni di login, che è pubblica;
- una pagina dove l'utente vede, rinomina e rimuove le sue passkey, e un'altra strada per entrare se le perde tutte;
- errori della libreria nei log, e all'utente un messaggio generico.

## Licenza

MIT, vedi [LICENSE](LICENSE).
