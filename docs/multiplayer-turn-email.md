# Multiplayer turn email

On the deployed server, mail goes straight to Resend: see [Email (Resend)](../DEPLOYMENT.md#email-resend). The relay below is for LAN testing.

Empirata can email a human player when a turn passes to their seat. The player opts in under **Game → Email for your turn**. Empirata sends a JSON POST with `to`, `round`, and `link` to the endpoint in `MATCH_MAIL_URL`. The relay holds the mail provider credentials and turns that request into an email. Players share the initial invite link themselves.

## Test on a LAN with Resend

### 1. Configure the sender

Create a [Resend API key](https://resend.com/api-keys) with sending access. For a one-recipient test, use `onboarding@resend.dev` as the sender and the email on your Resend account as the recipient. To send to other addresses, [verify a sending domain](https://resend.com/docs/dashboard/domains/introduction) and use a sender on that domain. [Resend test sender limits](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

On the match host, save the following as `relay.env` in a private directory outside the repository. Replace the example key and address.

```dotenv
RESEND_API_KEY=re_replace_me
MAIL_FROM="Empirata <onboarding@resend.dev>"
MAIL_TO=you@example.com
```

### 2. Start the relay

In the same private directory, save the example as `empirata-mail-relay.mjs`. It listens on loopback and accepts one configured recipient. Run it with Node 24 using `node --env-file=relay.env empirata-mail-relay.mjs`.

```js
import { createServer } from 'node:http';

const { RESEND_API_KEY, MAIL_FROM, MAIL_TO } = process.env;
if (!RESEND_API_KEY || !MAIL_FROM || !MAIL_TO) {
  throw new Error('Set RESEND_API_KEY, MAIL_FROM, and MAIL_TO');
}

const relay = createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/turn') {
    res.writeHead(404).end();
    return;
  }

  let notice;
  try {
    notice = await new Response(req).json();
  } catch {
    res.writeHead(400).end();
    return;
  }

  if (notice?.to !== MAIL_TO || !Number.isInteger(notice.round) || typeof notice.link !== 'string') {
    res.writeHead(400).end();
    return;
  }

  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: MAIL_TO,
        subject: notice.kind === 'seat' ? 'Empirata · Your seat link' : `Empirata · Your turn in round ${notice.round}`,
        text: `Open your seat to play:\n${notice.link}`,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!result.ok) console.error(`Resend returned HTTP ${result.status}`);
    res.writeHead(result.ok ? 204 : 502).end();
  } catch {
    console.error('Could not reach Resend');
    res.writeHead(502).end();
  }
});

relay.listen(4174, '127.0.0.1', () => console.log('Mail relay ready on port 4174'));
```

The provider request uses the [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email).

### 3. Send a test turn

In a second terminal, run this from your Empirata checkout.

```bash
HOST=0.0.0.0 MATCH_DEV=1 MATCH_MAIL_URL=http://127.0.0.1:4174/turn npm run match
```

1. Create a match with **Another player** using the host's LAN address, such as `http://192.168.1.25:4173/`.
2. Open Red's seat in a separate browser using the same LAN address. Set Red's **Email for your turn** to `MAIL_TO`.
3. End Blue's turn. Check for an email that opens the Red seat on the LAN.

Use the LAN address in both browsers. Empirata currently builds the emailed link from the host and port on the turn request and prefixes it with `http://`. A turn submitted from `localhost` produces a link to `localhost`. A public HTTPS deployment needs to account for that behavior.

If delivery fails, the turn still advances. Look for `match … mail failed` in the match server output and check the relay terminal for the provider response status. If the recipient has no email or `MATCH_MAIL_URL` is unset, the game advances without attempting delivery.
