# Security Policy

## Supported Versions

Security fixes are applied to the current production deployment and the latest
version of the `main` branch. Older commits, forks, and locally modified builds
are not actively supported.

## Reporting a Vulnerability

Please do not open a public issue with vulnerability details.

Use GitHub's private vulnerability reporting flow when it is available:

1. Open the repository's [Security Advisories](https://github.com/Daren9m/Encounterizer/security/advisories).
2. Select **Report a vulnerability**.
3. Include the affected page or component, reproduction steps, expected impact,
   and any suggested mitigation.

If private reporting is unavailable, open a public issue titled
`Security contact requested` without including sensitive details. A maintainer
will arrange a private channel for the report.

You can expect an acknowledgement within three business days and an initial
assessment within seven business days. Please allow time for a fix to be
developed and released before public disclosure.

## Scope

Encounterizer runs as a Cloudflare Worker backed by a D1 database, and supports
user accounts, campaigns, and shared campaign membership. Earlier releases were
a purely static client-side build; reports against either surface are welcome.

Security reports may include, but are not limited to:

**Accounts and sessions**

- authentication bypass, account takeover, or signing in as another user;
- session fixation, session lifetime or revocation flaws, including sessions
  that outlive password reset or the absolute session cap;
- weaknesses in email verification, password reset, or account deletion and
  export flows;
- gaps in abuse controls such as rate limiting or bot verification.

**Authorization and tenancy**

- reading or modifying another user's campaign, party, or account data;
- privilege escalation within a campaign, such as acquiring a role you were not
  granted, or bypassing the campaign-owner invariant;
- invitation flaws, including reuse, forgery, or acceptance by an unintended
  recipient;
- any cross-tenant leak through the `/api/v1/*` or `/api/auth/*` surfaces, or
  through D1 data isolation.

**Client and content**

- cross-site scripting or unsafe rendering of imported content;
- malicious monster, spell, map, or encounter import files;
- exposure of browser-local data outside the user's device;
- flaws that allow generated links or exported files to execute unintended code;
- cross-site request forgery, or weaknesses in origin and trusted-host checks.

**Supply chain and delivery**

- dependency or build-pipeline vulnerabilities that affect the deployed site;
- exposure of secrets, environment bindings, or deployment credentials.

Rules accuracy, balance concerns, and ordinary functional bugs are not security
issues — please report those through
[GitHub Issues](https://github.com/Daren9m/Encounterizer/issues).

## Safe Harbor

Good-faith security research is welcome when it avoids privacy violations,
service disruption, data destruction, and access beyond what is necessary to
demonstrate the issue. We will work with reporters to understand and resolve
valid findings and will credit them if they wish.
