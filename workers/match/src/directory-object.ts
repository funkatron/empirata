import { DurableObject } from 'cloudflare:workers';
import { DAY_MS, MAIL_LIMITS } from '../../../scripts/match-mail.mjs';
import type { Env } from './shared';

const DEFAULT_MATCH_CAP = 300;

/**
 * The one object that knows which match a seat belongs to. It also holds the two counts that cover every
 * match: how many matches exist, and how much mail went out in the last 24 hours.
 */
export class DirectoryObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS seat (token_hash TEXT PRIMARY KEY, match_id TEXT NOT NULL)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS mail (time INTEGER NOT NULL, address TEXT NOT NULL, kind TEXT NOT NULL)');
  }

  private count(query: string, ...bindings: Array<string | number>): number {
    return this.ctx.storage.sql.exec<{ n: number }>(query, ...bindings).one().n;
  }

  private cap(): number {
    const set = Number(this.env.MATCH_CAP);
    return Number.isInteger(set) && set >= 0 ? set : DEFAULT_MATCH_CAP;
  }

  /** Records a new match's seats. False when the server is full. */
  reserve(matchId: string, tokenHashes: string[]): boolean {
    if (this.count('SELECT COUNT(DISTINCT match_id) AS n FROM seat') >= this.cap()) return false;
    this.ctx.storage.transactionSync(() => {
      for (const hash of tokenHashes) {
        this.ctx.storage.sql.exec('INSERT INTO seat (token_hash, match_id) VALUES (?, ?)', hash, matchId);
      }
    });
    return true;
  }

  /** Takes back a reservation whose match could not be created. */
  release(matchId: string): void {
    this.ctx.storage.sql.exec('DELETE FROM seat WHERE match_id = ?', matchId);
  }

  find(tokenHash: string): string | null {
    const rows = this.ctx.storage.sql.exec<{ match_id: string }>('SELECT match_id FROM seat WHERE token_hash = ?', tokenHash).toArray();
    return rows[0]?.match_id ?? null;
  }

  /** The rule of createMailLimiter in scripts/match-mail.mjs, kept in storage so it outlasts this object's memory. */
  allowMail(to: string, kind: 'seat' | 'turn'): boolean {
    const time = Date.now();
    const address = to.toLowerCase();
    this.ctx.storage.sql.exec('DELETE FROM mail WHERE time <= ?', time - DAY_MS);
    const total = this.count('SELECT COUNT(*) AS n FROM mail');
    const mine = this.count('SELECT COUNT(*) AS n FROM mail WHERE address = ?', address);
    if (total >= MAIL_LIMITS.total || mine >= MAIL_LIMITS.perAddress) return false;
    if (kind === 'seat') {
      const seats = this.count("SELECT COUNT(*) AS n FROM mail WHERE address = ? AND kind = 'seat'", address);
      if (seats >= MAIL_LIMITS.seatPerAddress) return false;
    }
    this.ctx.storage.sql.exec('INSERT INTO mail (time, address, kind) VALUES (?, ?, ?)', time, address, kind);
    return true;
  }
}
