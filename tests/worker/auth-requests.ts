/// <reference types="@cloudflare/vitest-pool-workers/types" />

import { env } from 'cloudflare:workers';
import { expect } from 'vitest';

const testEnv = env as unknown as { APP: Fetcher; DB: D1Database };

export const app = testEnv.APP;
export const db = testEnv.DB;

export const origin = 'https://encounterizer.test';
export const password = 'correct horse battery staple';
export const turnstileToken = 'XXXX.DUMMY.TOKEN.XXXX';

export type TestUser = { email: string; cookie: string; id: string };

export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  return app.fetch(new Request(`${origin}${path}`, init));
}

export async function mutation(
  path: string,
  method: string,
  body: unknown,
  cookie?: string,
  extraHeaders: HeadersInit = {},
): Promise<Response> {
  return request(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin,
      'sec-fetch-site': 'same-origin',
      ...(cookie ? { cookie } : {}),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function cookieFrom(response: Response): string {
  const values = response.headers.getSetCookie();
  const value = values.find((candidate) => candidate.includes('session_token='));
  if (!value) throw new Error(`Expected a session cookie, received ${values.length} Set-Cookie values`);
  return value.split(';', 1)[0];
}

export async function createUser(name: string, email: string): Promise<TestUser> {
  const signup = await mutation('/api/auth/sign-up/email', 'POST', {
    name,
    email,
    password,
  }, undefined, { 'x-turnstile-token': turnstileToken });
  expect(signup.status).toBe(200);

  const signIn = await mutation('/api/auth/sign-in/email', 'POST', {
    email,
    password,
    callbackURL: '/campaigns',
    rememberMe: true,
  });
  expect(signIn.status).toBe(200);
  const cookie = cookieFrom(signIn);
  const user = await db.prepare('SELECT id FROM user WHERE email = ?1')
    .bind(email)
    .first<{ id: string }>();
  if (!user) throw new Error('Expected created user');
  return { email, cookie, id: user.id };
}
