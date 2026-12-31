import type { DirectoryObject } from './directory-object';
import type { MatchObject } from './match-object';

export interface Env {
  ASSETS: Fetcher;
  MATCH: DurableObjectNamespace<MatchObject>;
  DIRECTORY: DurableObjectNamespace<DirectoryObject>;
  MATCH_PUBLIC_URL?: string;
  MAIL_FROM?: string;
  /** Cloudflare Email Service. */
  EMAIL?: SendEmail;
  /** A relay that receives each notice as JSON instead of EMAIL. For tests and local runs; never set in production. */
  MATCH_MAIL_URL?: string;
  /** How many matches the directory accepts. Unset in production, where the default applies. */
  MATCH_CAP?: string;
}

/** Every match is found through this one directory object. */
export const DIRECTORY_NAME = 'main';

const BODY_LIMIT = 1_000_000;
const TOKEN_BYTES = 18;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export function refuse(status: number, reason: string): Response {
  return json(status, { reason });
}

export function tokenFrom(request: Request): string | null {
  const header = request.headers.get('authorization');
  const prefix = 'Bearer ';
  if (!header || !header.startsWith(prefix)) return null;
  const token = header.slice(prefix.length);
  if (!token || token.includes(' ')) return null;
  return token;
}

/** Throws on a body that is too large or is not JSON. */
export async function readBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error('no body');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  // Counted while reading: anyone can post here, and a body kept whole first could fill the Worker's memory.
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > BODY_LIMIT) {
      await reader.cancel();
      throw new Error('too large');
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function newToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

/** The directory stores this, never the token, so reading the directory gives nobody a seat. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
