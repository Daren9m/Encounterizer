import { describe, expect, it } from 'vitest';

import { createUser, db, request, type TestUser } from './auth-requests';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** `SESSION_ABSOLUTE_MS` in `src/lib/server/auth.ts`. */
const ABSOLUTE_CAP_MS = 30 * DAY_MS;

type SessionRow = {
  id: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  updatedAt: string;
};

/**
 * better-auth writes session timestamps as ISO-8601 strings even though the
 * migration declares these columns `INTEGER`; SQLite's dynamic typing stores
 * them as TEXT regardless. Read them back through `Date` rather than comparing
 * the raw column values.
 */
function epochMs(value: string): number {
  const parsed = new Date(value).getTime();
  if (Number.isNaN(parsed)) {
    throw new Error(`Unparseable session timestamp: ${JSON.stringify(value)}`);
  }
  return parsed;
}

function isoIn(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

async function sessionFor(user: TestUser): Promise<SessionRow> {
  const row = await db.prepare(
    `SELECT id, expiresAt, absoluteExpiresAt, updatedAt
       FROM session
      WHERE userId = ?1
      ORDER BY createdAt DESC
      LIMIT 1`,
  ).bind(user.id).first<SessionRow>();
  if (!row) throw new Error(`Expected a session row for ${user.email}`);
  return row;
}

function listCampaigns(user: TestUser): Promise<Response> {
  return request('/api/v1/campaigns', { headers: { cookie: user.cookie } });
}

/**
 * A session has two independent lifetimes: the rolling 7-day idle window that
 * better-auth refreshes on use, and our own 30-day absolute cap that nothing may
 * extend. The cap is enforced in two places with very different fragility —
 * `requirePrincipal` reads the public `session.additionalFields` value, while the
 * `databaseHooks.session.update.before` clamp reaches into better-auth internals.
 * These tests pin both, so a better-auth upgrade cannot silently drop the clamp
 * and leave a long-lived session renewing itself past the cap.
 */
describe.sequential('session absolute lifetime cap', () => {
  it('stamps a 30-day absolute cap when a session is created', async () => {
    const before = Date.now();
    const user = await createUser('Cap Create', 'cap-create@example.com');
    const after = Date.now();

    const session = await sessionFor(user);
    expect(epochMs(session.absoluteExpiresAt)).toBeGreaterThanOrEqual(before + ABSOLUTE_CAP_MS);
    expect(epochMs(session.absoluteExpiresAt)).toBeLessThanOrEqual(after + ABSOLUTE_CAP_MS);

    // The cap only ever bites because it sits beyond the rolling idle window. If
    // these were equal the session could never be refreshed up against it, and
    // the clamp below would be dead code.
    expect(epochMs(session.absoluteExpiresAt)).toBeGreaterThan(epochMs(session.expiresAt));
  });

  it('rejects and deletes a session once the absolute cap has passed', async () => {
    const user = await createUser('Cap Enforce', 'cap-enforce@example.com');
    const session = await sessionFor(user);

    // Day 31: the rolling window is still wide open, so only the absolute cap
    // can reject this request.
    expect(epochMs(session.expiresAt)).toBeGreaterThan(Date.now());
    await db.prepare('UPDATE session SET absoluteExpiresAt = ?1 WHERE id = ?2')
      .bind(isoIn(-DAY_MS), session.id)
      .run();

    const response = await listCampaigns(user);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: 'SESSION_EXPIRED' });

    const remaining = await db.prepare('SELECT count(*) AS count FROM session WHERE id = ?1')
      .bind(session.id)
      .first<{ count: number }>();
    expect(remaining?.count).toBe(0);
  });

  it('clamps a refreshed session to the absolute cap', async () => {
    const user = await createUser('Cap Clamp', 'cap-clamp@example.com');
    const session = await sessionFor(user);

    // better-auth refreshes when `expiresAt - expiresIn + updateAge <= now`
    // (`better-auth/dist/api/routes/session.mjs`). With `expiresIn` 7d and
    // `updateAge` 1d that is any session whose `expiresAt` falls inside 6 days,
    // so a two-day-old session is due a refresh on its next request. Left
    // unclamped the refresh would push `expiresAt` a further 7 days out, well
    // past the cap set here.
    const absoluteExpiresAt = isoIn(HOUR_MS);
    await db.prepare('UPDATE session SET expiresAt = ?1, absoluteExpiresAt = ?2 WHERE id = ?3')
      .bind(isoIn(5 * DAY_MS), absoluteExpiresAt, session.id)
      .run();

    const response = await listCampaigns(user);
    expect(response.status).toBe(200);

    const refreshed = await sessionFor(user);
    expect(refreshed.id).toBe(session.id);
    // `updatedAt` moving proves the refresh actually wrote, so a clamp failure
    // cannot hide behind a refresh that never ran.
    expect(epochMs(refreshed.updatedAt)).toBeGreaterThan(epochMs(session.updatedAt));
    expect(epochMs(refreshed.expiresAt)).toBeLessThanOrEqual(epochMs(absoluteExpiresAt));
    expect(epochMs(refreshed.expiresAt)).toBeGreaterThan(Date.now());
  });
});
