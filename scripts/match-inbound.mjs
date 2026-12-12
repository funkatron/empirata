/** Forwards mail that Resend receives for the domain to one address. */

const KEEP = 1000;

/** Creates the forwarder, or null unless all four settings are present. */
export function createInbound({ apiKey, secret, to, from, forward, verify }) {
  if (!apiKey || !secret || !to || !from) return null;
  let client = null;
  const resend = async () => {
    if (!client) client = new (await import('resend')).Resend(apiKey);
    return client;
  };
  return {
    to,
    verify: verify ?? (async (payload, headers) => (await resend()).webhooks.verify({
      payload,
      webhookSecret: secret,
      headers: {
        id: headers['svix-id'],
        timestamp: headers['svix-timestamp'],
        signature: headers['svix-signature'],
      },
    })),
    forward: forward ?? (async (emailId) => {
      const { error } = await (await resend()).emails.receiving.forward({ emailId, to, from });
      if (error) throw new Error(error.message ?? 'forward failed');
    }),
  };
}

/** Remembers recent ids so a retried webhook does not forward the same mail twice. */
export function createSeen(keep = KEEP) {
  const ids = new Set();
  return {
    has: (id) => ids.has(id),
    add(id) {
      ids.add(id);
      if (ids.size > keep) ids.delete(ids.values().next().value);
    },
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Daily cap that counts only forwards that went through, so a Resend outage cannot use it up. */
export function createForwardCap(total = 40, now = Date.now) {
  let times = [];
  const prune = () => { const t = now(); times = times.filter((time) => t - time < DAY_MS); };
  return {
    open() { prune(); return times.length < total; },
    record() { times.push(now()); },
  };
}
