/** Mail for seat links and turns: Resend when a key is set, else the MATCH_MAIL_URL relay. */

export const DAY_MS = 24 * 60 * 60 * 1000;
// Resend's free plan allows 100 a day. These stay under it and stop one address taking it all.
export const MAIL_LIMITS = { total: 90, perAddress: 40, seatPerAddress: 5 };
const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

/** A rolling 24-hour count. It is held in memory, so a server restart clears it. */
export function createMailLimiter(limits = MAIL_LIMITS, now = Date.now) {
  let sent = [];
  return (to, kind) => {
    const time = now();
    sent = sent.filter((entry) => time - entry.time < DAY_MS);
    const address = to.toLowerCase();
    const mine = sent.filter((entry) => entry.address === address);
    if (sent.length >= limits.total || mine.length >= limits.perAddress) return false;
    if (kind === 'seat' && mine.filter((entry) => entry.kind === 'seat').length >= limits.seatPerAddress) return false;
    sent.push({ time, address, kind });
    return true;
  };
}

export function validAddress(to) {
  return typeof to === 'string' && to.length <= 254 && ADDRESS.test(to);
}

export function resendMessage(from, notice) {
  const turn = notice.kind === 'turn';
  return {
    from,
    to: notice.to,
    subject: turn ? `Empirata: your turn in round ${notice.round}` : 'Empirata: your seat link',
    text: `${turn ? 'It is your turn.' : 'Keep this email to return to your match.'}\n\n${notice.link}\n\nAnyone with this link can play your seat.`,
  };
}

/** Sends through a Cloudflare Email Service binding. `from` is written `Name <address>`. Failures throw with a `code`. */
export function createBindingSender(binding, from) {
  const [, name, email] = /^(.+?)\s*<([^<>]+)>$/.exec(from ?? '') ?? [];
  if (!binding || !email) return null;
  return async (notice) => { await binding.send(resendMessage({ email, name }, notice)); };
}

/** Returns `send(notice)`, or null when no mail service is configured. */
export function createSender({ resendKey, from, publicUrl, mailUrl, fetcher = fetch }) {
  let url = mailUrl;
  let headers = { 'content-type': 'application/json' };
  let body = (notice) => notice;
  // Resend needs a fixed public address, so a request's Host header never reaches the mail.
  if (resendKey && from && publicUrl) {
    url = 'https://api.resend.com/emails';
    headers = { ...headers, authorization: `Bearer ${resendKey}` };
    body = (notice) => resendMessage(from, notice);
  }
  if (!url) return null;
  return async (notice) => {
    const response = await fetcher(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body(notice)),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  };
}
