# Bug report

Two passes. The **second pass** (2026-10-08, below) covers the code added since
the first: the volunteer completion link and details screen, the volunteer
table's row and bulk actions, transfer-receipt uploads, account management,
backup, search, rate limiting and the status-notification paths. **All of it is
fixed except S5**, which is left open by decision (see its entry). The **first
pass** further down is kept as it was; everything in it was fixed.

---

# Second pass — fixed, except S5

Ordered by severity. Each entry gives the symptom, the mechanism, how it was
confirmed, the fix that was suggested, and a `Fixed` note saying what actually
changed and how that was checked. "Verified" means it was reproduced against a
running instance or the real database layer, always on a **copy** of
`local.db` in a scratch directory with SMTP disabled. "From the code" means it
was found by reading and was not reproduced.

## S1. An anonymous upload can run script on the dashboard's origin

**Severity: critical.** Stored XSS from a public, unauthenticated form, fired by
the staff who open it.

`saveUploadedFile` (`src/lib/server/upload.ts:99`) checks the file's
_extension_ against an allowlist but stores `file.type` as given by the
browser. `/files/[name]` serves that stored type back as `Content-Type`, and
decides inline vs. download with `inlineSafe`
(`src/routes/files/[name=filename]/+server.ts:343`):

```ts
mimeType.startsWith('image/') && mimeType !== 'image/svg+xml';
```

That is an exact-string comparison. A part posted with
`Content-Type: image/svg+xml; charset=utf-8` arrives in `File.type` as exactly
that (Node normalises the case but keeps the parameter), passes `startsWith`,
fails the `!==`, and is served **inline as SVG**. An SVG document opened
directly runs its `<script>` in the page's origin, and `nosniff` does not help
because the declared type is already the dangerous one.

Every public upload path reaches this: the donor transfer receipt
(`/donate?/uploadReceipt`, which needs only a guessable sequential reference),
`/apply` documents and in-kind photos. The receipt path is the sharpest,
because `notifyDonationReceipt` emails finance a prompt to go and open it.
Script running there has the staff member's session for same-origin requests,
and `handleCsrf` passes them, since the `Origin` is the app's own. That means
it can create accounts, export, read case files.

**Verified.** Uploaded `r.png` containing an SVG with a `<script>` as a receipt
against `SAF-DON-2026-9001` with part type `image/svg+xml; charset=utf-8`: the
action returned `receiptUploaded`. Fetching it as a super admin returned `200`,
`content-type: image/svg+xml; charset=utf-8`,
`content-disposition: inline; filename="r.png"`, body intact. Headers checked
with curl; the script was not executed in a browser.

**Fix.** Do not trust the client's type. Derive the stored MIME from the
(already allowlisted) extension, and keep `.svg` off the list. In `inlineSafe`,
compare the essence (`mimeType.split(';')[0].trim().toLowerCase()`) against an
allowlist (`application/pdf`, `image/jpeg|png|webp|avif|heic`) instead of
blocklisting one string. Belt and braces: add
`Content-Security-Policy: default-src 'none'; sandbox` to every `/files`
response. Existing `files` rows with a parameterised `image/svg+xml` type need
correcting in a migration.

**Fixed.** `saveUploadedFile` now stores the type from a table keyed by the
allowlisted extension and ignores `File.type`. `/files` takes the type from the
stored name's extension rather than `files.mime_type`, so a row written before
the fix cannot carry a hostile type back out. No migration was needed: every
existing row was plain `image/jpeg|png|webp`. `inlineSafe` is an allowlist
compared on the essence, and every non-PDF response carries
`Content-Security-Policy: default-src 'none'; … sandbox`. PDFs are left out of
the CSP because Chrome will not open its viewer in a sandboxed document.

Re-run of the same upload: stored as `image/png`, served
`content-type: image/png` with `nosniff` and the sandbox CSP, so the SVG
cannot render or run. A real public photo still serves `image/webp` inline.

## S2. Creating a staff account signs the administrator in as that account

**Severity: high.** The admin silently becomes someone else, and everything
they do afterwards is audited under the new person's name.

`/dashboard/users?/create` (`src/routes/dashboard/users/+page.server.ts:94`)
calls `auth.api.signUpEmail` with the admin's request headers. Better Auth's
`autoSignIn` defaults to **on** (`emailAndPassword` in `src/lib/server/auth.ts`
does not turn it off), so sign-up creates a session for the new user and emits
its cookie. `sveltekitCookies` copies every `set-cookie` from a server-side
`auth.api.*` call onto the current SvelteKit response, which replaces the
admin's `session_token`.

**Verified.** Signed in as a super admin, created `lower@example.org` as
`program_staff`: the action reported success, the cookie jar's
`session_token` changed, `/dashboard/users` went from `200` to `403`, and
`/dashboard/password` now showed `lower@example.org` as the signed-in account.

**Fix.** `emailAndPassword: { autoSignIn: false }`. `/setup` relies on the
auto sign-in to land the first admin on `/dashboard`, so it should then sign
in explicitly (`auth.api.signInEmail`) or redirect to `/login`. Also delete any
`session` rows already minted for accounts created this way.

**Fixed.** `autoSignIn: false` in `auth.ts`. `/setup` now signs the first
admin in explicitly with `signInEmail`. One consequence had to be handled:
with `autoSignIn: false`, Better Auth stops throwing on a duplicate address and
returns a synthetic user under a made-up id, so a public form cannot be used
to probe for accounts. The users screen now checks for the address itself
(case-folded) and returns 409, and both callers refuse if the role update
touched no row.

Verified: after creating `New.Worker@Example.org`, the admin's
`session_token` was unchanged, `/dashboard/users` still returned 200, and the
new account had 0 sessions. Re-posting `NEW.worker@example.org` got a 409 and
no second row.

**Not done:** sessions minted for accounts created before this fix are still
in the `session` table. They expire on their own; delete them by hand if you
want them gone sooner.

## S3. An email typed with a capital letter creates an account with no role, and can brick `/setup`

**Severity: high.**

Better Auth lowercases the address on sign-up
(`node_modules/better-auth/dist/api/routes/sign-up.mjs:165`). Both callers then
assign the role by matching the address **as typed**:

- `/setup` (`src/routes/setup/+page.server.ts:92`):
  `.where(eq(user.email, form.data.email))`
- `/dashboard/users?/create` (`+page.server.ts:117`): same.

`emailField()` does not lowercase. For `Admin@Example.org` the `UPDATE`
matches nothing. The account exists with no role, the action still reports
success, and on `/setup` the user count is now 1, so the route **closes
permanently**. The installation then has no super admin, and the only fix is
editing the database by hand.

The same mismatch sits in the login audit lookup
(`src/routes/login/+page.server.ts:72`), which quietly undoes first-pass fix
#13 (login rows carrying a user id) for anyone who types their address with a
capital.

**Verified.** `/setup` with `Admin.Test@Example.org` redirected to
`/dashboard`; the row was `admin.test@example.org` with `role` and `role_id`
both null; `/setup` then 302'd to `/login`; `/dashboard/users` and
`/dashboard/applications` returned `403`. Creating `New.Worker@Example.org`
from the users screen reported `ok` and left that account roleless too.

**Fix.** Lowercase in `emailField()` (`.trim().toLowerCase()` before the
check), or better, take the id from `signUpEmail`'s return value and update
`where(eq(user.id, created.user.id))`. That also removes the race between two
concurrent `/setup` posts, which can both pass `isFirstRun()`.

**Fixed.** Both callers now take the id from `signUpEmail`'s return value and
update `where(eq(user.id, …))`. The login audit lookup is case-folded.
`emailField()` was left alone, so stored data and every other form are
untouched.

Verified: `/setup` with `Admin.Test@Example.org` gave a `super_admin` and
`/dashboard/users` returned 200. `New.Worker@Example.org` got
`program_staff`. A login as `ADMIN.Test@example.org` wrote a `login` audit
row carrying the user id.

## S4. Re-saving a volunteer's details duplicates checked references and verified licences, and resets the approval gate

**Severity: high.** This is the failure `AGENTS.md` says
`updateVolunteerDetails` exists to prevent ("Without that, a volunteer
reopening their link would silently reset the approval gate"), and it happens
through both doors.

`updateVolunteerDetails` (`src/lib/server/volunteers.ts:800-927`) keeps
credentials and references that staff have acted on (non-`pending`), deletes
the rest, then **inserts every row it was posted** as new `pending` rows. But
both forms prefill _all_ rows, including the kept ones:

- `/volunteer/continue/[token]` load, `references:` / `credentials:` defaults
- `/dashboard/volunteers/[id]/details` load, same

So a submit posts the kept rows back, and they are inserted a second time as
`pending`. Then:

- `recomputeReferences` requires every reference to be `satisfactory`, so
  `references_checked` flips to false;
- `recomputeCredentials` requires every credential to be `verified`, so
  `credentials_verified` flips to false and `setVolunteerStatus` **refuses
  approval** ("must be verified before approval");
- the coordinator now sees each referee and licence twice, one checked and
  one not.

Every "Save" on the staff details screen does this. That screen exists for
recording half a phone call and coming back to finish it, so saving more than
once is normal use.

**Verified** with a scratch vitest against a DB copy, calling the real
`updateVolunteerDetails`: two references marked `satisfactory` gave
`references_checked = true`. Re-posting what the form prefills left four rows
(`satisfactory, satisfactory, pending, pending`) and `references_checked =
false`. The credential path is the same code and was not run separately.

**Fix.** Prefill only the replaceable (`pending`) rows and show the locked ones
read-only, which the details page already counts in `data.locked`. Or post
row ids and have `updateVolunteerDetails` skip any posted row whose id is
kept. The first fix is smaller and also stops a volunteer from editing a
referee's details after the referee has been contacted.

**Fixed differently from the suggestion.** Prefilling only the `pending` rows
would have broken the volunteer's link, which requires two references: a
volunteer whose two referees had already been contacted would have been
asked for two more. Instead, `updateVolunteerDetails` skips any posted row
identical to a kept one, comparing every field the form carries after
trimming and case-folding. Re-posting the prefilled form is therefore a no-op.
A referee or licence that actually changed still arrives as a new `pending`
row, because nobody has checked the new one.

Verified with the real `updateVolunteerDetails` against a DB copy. Two
satisfactory references and one verified licence, re-posted with whitespace
noise, stayed two rows and one row, with `references_checked` and
`credentials_verified` both still true. Changing one referee's phone added one
`pending` row and correctly set `references_checked` to false.

## S5. The approval gate never reads `references_checked`

**Severity: medium.** Doc and code disagree on a safeguarding control.

`AGENTS.md` lists `references_checked` among the derived columns "the approval
gate reads". `LOCKED_SECTIONS` tells coordinators that references cannot be
hidden because "the reference checks are a safeguarding control". But
`setVolunteerStatus` (`src/lib/server/workflow.ts:567-611`),
`canApproveVolunteer` (`:645`) and `addPlacement` check only the safeguarding
checklist and credentials. A volunteer with no references, or with one marked
**unsatisfactory**, can be approved and placed with a beneficiary.

§3.6 of the spec states only the checklist as the hard rule, so this may be a
documentation error rather than a code one. But the dashboard is telling staff
the opposite of what is enforced, and that needs settling either way.

**From the code.**

**Fix.** If references are meant to gate, add `referencesChecked === true` to
`canApproveVolunteer` and the `approved` branch of `setVolunteerStatus`, with
its own 422 message, so placement inherits it. If they are not meant to gate,
correct `AGENTS.md` and the `LOCKED_SECTIONS` wording.

**Left open by decision (2026-10-08).** The gate stays as it is: the
checklist and licences only, which is what §3.6 makes a hard rule. The reason
given was to leave managers as much freedom as possible over when references
are good enough. The documentation mismatch also stands: `AGENTS.md` still
says the gate reads `references_checked`, and `LOCKED_SECTIONS` still calls
references a safeguarding control. Correct one or the other when this is
revisited.

## S6. Opening a volunteer's page mints a live, writable link, even for read-only staff

**Severity: medium.**

The load of `/dashboard/volunteers/[id]` (`+page.server.ts:83`) runs under
`volunteers.read` and calls `ensureInvite`, which creates an **active** invite
on first view and returns its URL to the page. So:

- a user with only `volunteers.read` is handed a URL that writes to the
  volunteer's file (`updateVolunteerDetails`): a write path without
  `volunteers.write`;
- every volunteer anyone has ever looked at has a working completion link,
  whether or not a coordinator meant to send one;
- the link stays active after the volunteer completes it and after approval,
  so whoever holds it can keep rewriting the file, and through S4 keep
  resetting the gate.

Separately, `ensureInvite` is read-then-insert against a unique index on
`volunteer_application_id`. Two first loads at once (a hover preload plus the
click) can make the second insert throw, which is a 500.

**From the code.**

**Fix.** Create the invite only from a `volunteers.write` action (save or
send), and omit `url` from the load for anyone without `volunteers.write`.
Use `insert … onConflictDoNothing()` and then select. Consider deactivating
the link when a volunteer reaches an approved stage.

**Fixed.** The load calls `ensureInvite` only for `volunteers.write`, and
otherwise reads the invite with `getInvite` and returns no URL. The page shows
a one-line explanation in place of the link and its send controls.
`ensureInvite` inserts with `onConflictDoNothing` on the application id and
reads back the winner. **Not changed:** the link still stays active after
completion and approval. That is a workflow choice, and S4's fix removes what
made it harmful.

Verified: a `volunteers.read`-only account viewing a volunteer created no
invite, and the page contained no `/volunteer/continue/` URL. An admin's view
created one. Four concurrent first views all returned 200 and created exactly
one.

## S7. "Place them" with no programme chosen is a 500

**Severity: medium.**

`addPlacement` (`src/routes/dashboard/volunteers/+page.server.ts:590`):

```ts
const pillarId = Number(formData.get('pillarId'));
pillarId: Number.isFinite(pillarId) ? pillarId : null,
```

The sheet posts `pillarId=""` until a programme is picked
(`volunteer-sheet.svelte:128`), and `Number('') === 0`. With `foreign_keys = ON`
the insert fails on `pillar_id = 0`, and the error is not caught. Placement is
offered as optional ("No programme" is a rendered state), so this is the
default path rather than an edge case.

**Verified** at the SQL level: `insert into volunteer_placements
(volunteer_application_id, pillar_id) values (1, 0)` gives `FOREIGN KEY
constraint failed`.

**Fix.** `const raw = String(formData.get('pillarId') ?? ''); const pillarId =
raw ? Number(raw) : null;` with a positive-integer check.

**Fixed** as suggested, rejecting anything other than a positive integer.
Verified: posting `pillarId=` returned "Placed." and stored `pillar_id NULL`.

## S8. Smaller items

- **Two reads of a volunteer's file write no audit row.** The
  `/volunteer/continue/[token]` load and the `/dashboard/volunteers/[id]/details`
  load both read the full application (date of birth, prior-conviction
  answer, references), and neither calls `audit()`. `AGENTS.md`: "Reads too,
  not just writes". The staff screen should write `viewed`. The token page
  should write one with `metadata: { via: 'invite' }`, so a forwarded link
  shows up as reads. `markRead` on the volunteer table also writes nothing.
  _From the code._

- **The bulk status message blames safeguarding for every refusal.**
  `bulkStatus` reports any `HttpError` as "skipped — safeguarding incomplete",
  including the unverified-licence 422 and a 400 for a status that is not a
  volunteer status. Carry `err.body.message` per volunteer instead. _From the
  code._

- **`recomputeReferences`' docstring describes a different rule.** It says
  "every reference has an outcome recorded and none of them came back
  unsatisfactory". The code requires every reference to be `satisfactory`, so
  `contacted` and `unreachable` hold the flag false. The code is the safer of
  the two, so fix the comment. _From the code._

- **`contentCrud`'s `restore` comment is wrong about `existingRow`.** It says
  `existingRow` "filters tombstones out", but it does not
  (`src/lib/server/crud.ts:155`). So `edit` and `delete` will act on a
  soft-deleted row posted by id, for example editing a deleted disbursement
  that no list shows. Add `isNull(table.deletedAt)` to `existingRow` where the
  table supports it. _From the code._

**All four fixed.** `viewed` audit rows on both loads, the token page's with
`metadata: { via: 'invite', inviteId }`. `markRead` writes one `updated` row
per volunteer. `bulkStatus` names each volunteer with the gate's own message.
The docstring now states the real rule. `existingRow` excludes tombstones,
which also makes `restore`'s comment true.

## How the second pass was checked

- A dev server on port 5199 against a copy of `local.db`, with
  `SMTP_HOST`/`SMTP_USER`/`MAIL_ADMIN` blanked so no mail could leave, and
  `RATE_LIMIT_DISABLED=1`. The users were deleted from that copy to exercise
  `/setup`. The real database was never written to.
- `updateVolunteerDetails` driven directly from a throwaway vitest spec (since
  deleted) against another copy.
- **Environment note:** the default `node` on this machine is v24, but
  `better-sqlite3`'s native build in `node_modules` targets ABI 127 (Node 22).
  Under v24, anything that opens the database (vitest server specs, `vite
dev`) fails with `NODE_MODULE_VERSION 127 … requires 137`. `/usr/bin/node`
  is v22 and works. Either rebuild the addon or pin the Node version.

- After the fixes: `svelte-check` 0 errors (99 warnings, the same count as
  before the fixes), eslint clean on every changed file, and the server unit
  tests at 117/117 under Node 22. Each fix was then re-run against a fresh
  copy over HTTP (S1, S2, S3, S6, S7) or through the real writer (S4). The
  evidence is quoted under each entry.

Not re-checked in this pass: the areas the first pass fixed, apart from where
a new finding touches them (S3 on login auditing).

---

# First pass — all fixed

A read of the server layer (`src/lib/server/**`, `src/hooks.server.ts`), the
public form paths (`/apply`, `/volunteer`, `/contact`, `/donate`, `/forms/*`)
and the dashboard routes, against the invariants stated in `AGENTS.md` and
`README.md`.

`svelte-check` reports 0 errors, so nothing here is a type error — these are
behavioural bugs, most of them cases where the code does the opposite of what
its own comment says it does.

Ordered by severity. Each entry gives the symptom, the mechanism, and the fix.

**Status: all fixed.** Each entry carries a `Fixed` note saying what changed.
Verified by running the app against a throwaway copy of `local.db` and
exercising each fix over HTTP — the evidence is quoted under the entries.
`svelte-check` 0 errors (88 pre-existing warnings), eslint clean apart from two
pre-existing `{@html}` warnings in `about/+page.svelte`, `vite build` succeeds.

---

## 1. A suspended staff account keeps full access — `banned` is never enforced

**Severity: critical.** Security control that does nothing.

`src/routes/dashboard/users/+page.server.ts:199-218` writes `user.banned = true`
and the table renders a "Suspended" badge (`user-name-cell.svelte:8`). Nothing
reads that column on the authentication path:

- `requireUser()` (`src/lib/server/permissions.ts:392`) checks only
  `event.locals.user`.
- `loadAccess()` (`:282`) selects role, permissions and pillar assignments; it
  never selects `banned`, and `Access` has no field for it.
- `handleBetterAuth` (`src/hooks.server.ts:87`) trusts whatever
  `auth.api.getSession` returns.
- Better Auth's ban enforcement lives in its `admin` plugin, which is **not**
  enabled — `src/lib/server/auth.ts:13` loads only `sveltekitCookies`.

A suspended caseworker's existing session keeps working, and they can sign in
again afterwards. The only place `banned` is read at all is an assignee picker
(`src/routes/dashboard/in-kind/[id]/+page.server.ts:196`).

**Fixed.**

- `Access` gains `isBanned`, resolved in `loadAccess` from `banned` _and_
  `banExpires` (an expiry in the past is a suspension that has run its course).
- `requireUser` refuses a suspended account. It signs the session out and
  redirects to `/login?suspended=1` rather than throwing a bare 403 — the only
  sign-out control in the app is an action on `/dashboard`, itself behind this
  guard, so a 403 would have been a dead end with no way out.
- `can()` returns false for a suspended account, so no nav item is drawn that
  the guard would then refuse.
- `/files/[name]` reads `loadAccess` directly rather than going through
  `requireUser`, so the check is repeated there — otherwise a suspended
  caseworker would have kept downloading case documents.
- `setBanned` now deletes the account's `session` rows, so the suspension does
  not wait for the user's next request, and clears `banExpires` alongside the
  flag.
- `/login` renders the reason when it is redirected to with `?suspended=1`.

---

## 2. `z.coerce.boolean()` on hidden inputs inverts every "No"

**Severity: critical.** This is the exact trap `AGENTS.md` documents under
"Gotchas", and it is live in five places. `Boolean("false") === true`, verified
against this repo's zod build:

```
z.coerce.boolean().parse('false')                      // => true
z.coerce.boolean().refine(v => v === true).safeParse('false')  // => success
```

It only bites where the browser posts the _string_ `"false"`, i.e. a hidden
input mirroring a boolean or a `<select>` whose "No" option has `value="false"`.
The three public forms that use `dataType: 'json'` (`/apply`, `/volunteer`,
`InKindForm`) post real booleans and are unaffected in practice, but they carry
the same schemas and will break the moment a hidden input is added.

### 2a. `/donate` — three fields, including newsletter consent

`src/routes/donate/schema.ts:38,42,51` uses `z.coerce.boolean()`, and
`src/routes/donate/+page.svelte:402,424,429` posts them through
`<input type="hidden" value={$form.isAnonymous}>` etc. Result:

- `joinNewsletter` is **always** true, so `+page.server.ts:317`
  (`if (data.joinNewsletter && email)`) subscribes every donor who supplies an
  email address, whether or not they ticked the box. That is a consent failure,
  not a display bug.
- `isAnonymous` is always true — every gift is recorded as anonymous, so no
  donor can ever be publicly thanked.
- `isDiaspora` is always true.

### 2b. `/contact` — newsletter consent again

`src/routes/contact/schema.ts:57`, posted by
`src/routes/contact/+page.svelte:303` as `value={String($form.joinNewsletter)}`.
`src/lib/server/contact.ts:201` then subscribes every sender who gave an email,
directly contradicting the comment above it ("A sender who did not tick the box
has not joined anything by writing to us").

### 2c. The dynamic form engine — every checkbox, including consent boxes

`src/lib/server/forms.ts:226-230`:

```ts
return required
	? z.coerce.boolean().refine((value) => value === true, `${field.label} is required`)
	: z.coerce.boolean().default(false);
```

`DynamicForm.svelte` is deliberately on the default multipart `dataType`
(`:36`), and `InputComp.svelte:70-75` renders `checkboxSingle` as a `<Checkbox>`
plus `<input type="hidden" bind:value={$form[name]}>`. So a box the user ticks
and then unticks posts `"false"` and is stored as `true`, and a **required
consent checkbox is satisfied by a direct POST of `consent=false`** — the
`.refine` passes because coercion has already turned the string into `true`.

### 2d. Dashboard: "Visible on the site" and "Required?" cannot be set to No

`src/routes/dashboard/pages/[id]/+page.server.ts:68` (`isPublished`) and
`src/routes/dashboard/forms/[id]/+page.server.ts:87` (`isRequired`) are fed by
`<SelectComp>` whose options are literally `{ value: 'false', name: 'No' }`
(`src/lib/dashboard/options.ts:11-14`, `forms/[id]/+page.svelte:57-60`).
Choosing "No" saves `true`. A staff member cannot hide a content block, and
cannot make a form field optional again.

### 2e. Latent, currently masked by `dataType: 'json'`

`src/routes/apply/schema.ts:106` (`safeToContact`) and `:122`
(`consentToVerify`); `src/routes/volunteer/schema.ts:127` (`isProfessional`),
`:137` (`hasPriorConviction`); `src/lib/inKind.ts:257,259,274,295,296,306,
311,312,314,318`. `safeToContact` and `hasPriorConviction` are the ones to care
about — both are safety-relevant and both would silently invert.

**Fixed.** `flagField` moved from `$lib/server/crud.ts` to
`$lib/forms/fields.ts` (re-exported from `crud.ts`, so the dashboard schemas
keep their single import) — the public schemas need it and cannot import
anything under `$lib/server`. A new `optionalFlagField()` sits beside it for the
tri-state case. Every `z.coerce.boolean()` in the repo is gone; the remaining
`z.coerce` calls are all numbers.

Consent gates compose as `flagField(false).refine((v) => v === true, …)`, which
is the ordering that matters: the string is resolved to a real boolean _before_
the refine sees it, so a POST of `consent=false` now fails.

The sweep also caught eight multi-line consent refines a single-line grep had
missed — `consentToStore`, `declareAccurate`, `acknowledgeNoGuarantee` on
`/apply`; `consentBackgroundCheck`, `agreeCodeOfConduct`, `declareAccurate`,
`acknowledgeNoGuarantee` on `/volunteer`; `consentToContact` on the in-kind
form. All were defeatable by posting the string `"false"`.

`hasPriorConviction` became `optionalFlagField()` rather than `flagField(false)`
— "not answered" and "they said no" are different facts on a safeguarding
question. This also fixed a second-order bug: the cross-field refine at
`volunteer/schema.ts:194` requires `priorConvictionDetail` whenever
`hasPriorConviction` is true, so under coercion every volunteer who ticked
**No** was being asked to describe a conviction they had not disclosed.

Verified against the exact strings the browsers post — 23 assertions over the
five public schemas, covering both the unticked (`"false"`) and ticked
(`"true"`) cases, each consent gate refusing `"false"`, `safeToContact` holding
"No", and the `hasPriorConviction` tri-state. All pass. `svelte-check` is at 0
errors (88 pre-existing warnings unchanged), `eslint` clean, `vite build`
succeeds.

---

## 3. The anti-spam honeypot is dead code and tells bots they were caught

**Severity: high** (the whole mechanism is inert).

Every schema declares the honeypot as
`website: z.string().max(0).optional().or(z.literal(''))`
(`src/lib/server/forms.ts:376`, `src/routes/donate/schema.ts:54`,
`src/lib/inKind.ts:330`).

Any non-empty value fails `max(0)` **and** fails the `z.literal('')` branch, so
the form is invalid and the handler returns at the "please check the highlighted
fields" branch. The honeypot check that follows —
`src/lib/server/formSubmit.ts:284`, `src/routes/donate/+page.server.ts:190`,
`:399` — is unreachable, because `form.data.website` can only be `''` or
`undefined` when `form.valid` is true.

The effect is the opposite of what the comments describe: instead of "accepted
silently and discarded", a bot gets a 400 with field-level errors, which is
exactly the feedback that lets it learn to leave the field alone.

**Correction to the above:** only **three** of the six honeypots were broken.
`/apply`, `/contact` and `/volunteer` already used `.max(200)` and worked; the
`.max(0)` was in `$lib/server/forms.ts` (every dynamic form), `donate/schema.ts`
and `$lib/inKind.ts`.

**Fixed.** Those three now use `.max(200)`, so the field survives validation and
the explicit check fires.

Verified: posting `website=http://spam.example` to `/donate` returns
`{"type":"success"}` with "Thank you" and the donations count is unchanged.

---

## 4. `/login` open redirect — `//evil.com` passes the guard

**Severity: high.**

`src/routes/login/+page.server.ts:59-62`:

```ts
const redirectTo = event.url.searchParams.get('redirectTo');
// Only same-origin paths — an open redirect on a login form is a
// ready-made phishing step.
throw redirect(302, redirectTo?.startsWith('/') ? redirectTo : '/dashboard');
```

`startsWith('/')` accepts protocol-relative URLs. `?redirectTo=//evil.com`
starts with `/`, and browsers resolve `//evil.com` as `https://evil.com` — so a
staff member who signs in through a crafted link lands on an attacker's page,
having just typed their password. `/\evil.com` behaves the same way in most
browsers.

**Fixed.** The guard is now `/^\/(?![/\\])/`, which requires a leading slash and
rejects a second `/` or `\`.

Verified against a real signed-in POST: `//evil.com` → `Location: /dashboard`,
`/\evil.com` → `/dashboard`, `https://evil.com` → `/dashboard`, and a genuine
`/dashboard/donations` is still honoured.

---

## 5. §3.10 pillar scope is missing on the disbursements screen

**Severity: high.** One of the two rules `AGENTS.md` calls load-bearing.

`disbursements` carries a `pillar_id` (`schema.ts:1108`) and hangs off
`form_submission_id` (`:1102`), so it is case data. But
`src/routes/dashboard/disbursements/+page.server.ts:17-25` builds a plain
`contentCrud` with no `filter`, and `contentCrud.load` applies only
`isNull(deletedAt)` (`src/lib/server/crud.ts:108-114`). A `program_staff`
scoped to Mental Wellness — the role holds `disbursements.read`/`.write` by
default (`src/lib/permissions.ts:217-218`) — sees every disbursement in every
pillar, with beneficiary, amount and narrative.

The same load leaks two more cross-pillar lists into the pickers:

- `:36-41` — every beneficiary name (up to 500).
- `:42-47` — every case reference number (up to 500).

And the `add`/`edit` actions accept any `formSubmissionId` and `pillarId`, so a
scoped caseworker can also attach a disbursement to another pillar's case.

**Fixed**, in `contentCrud` rather than in the one screen, because the latent
half below is the same bug.

- New `pillarColumn` option folds the scope into the list **and** into `add`,
  `edit` and `delete`. An edit checks both ends — the row as it stands, so
  another programme's record cannot be edited, and the values coming in, so a
  record cannot be pushed into a programme the user cannot see.
- New `beforeWrite` hook, used here to read `pillar_id` back from the case the
  payment is against. Without it the check had a hole the size of the field it
  checks: post another pillar's `formSubmissionId` with `pillarId` blank and the
  row lands with a null pillar, visible to everyone.
- The beneficiary and case pickers are scoped to cases the user can already
  open; the pillar picker to pillars they are assigned to.
- The checks sit _outside_ the actions' `try`, so a refusal is a 403 with its
  real message rather than being swallowed by the catch and reported as
  "Could not add".

**One bug found while testing this fix.** The first version keyed on
`pillarColumn.name`, which is the _database_ name (`pillar_id`). Validated form
data is keyed by the Zod schema's camelCase, and a Drizzle `select()` row by the
table's property name — so both lookups read `undefined` and every check was a
silent no-op. It looked right and refused nothing: a scoped caseworker could
still edit, delete and create across pillars. It now resolves the property name
off the table object and throws at construction if the column does not belong to
the table.

Verified with a `program_staff` scoped to Medical Hardship, against
disbursements in two pillars plus one with no pillar:

| action                            | before                     | after                                                 |
| --------------------------------- | -------------------------- | ----------------------------------------------------- |
| list                              | all three rows             | own pillar + the null-pillar row; other pillar hidden |
| edit another pillar's row by id   | 200, `paid_to` overwritten | **403**                                               |
| delete another pillar's row by id | 200, soft-deleted          | **403**                                               |
| add into another pillar           | 200, row created           | **403**                                               |
| edit / add in own pillar          | 200                        | 200                                                   |

Four `pillar_scope` denials were written to `audit_log`, and an unrestricted
`super_admin` still sees all three rows.

---

## 6. CSV/print export bypasses `data.export` and writes no audit row

**Severity: high** for a system whose spec (§3.11) requires every case read to
be logged.

`src/lib/components/Table/table-export.svelte` scrapes the rendered
`<table>` out of the DOM and hands back CSV or a print window. It is rendered
unconditionally by `data-table.svelte:389`, which is used by
`dashboard/applications`, `dashboard/volunteers`, `dashboard/donors`,
`dashboard/audit` and others.

- The `data.export` permission (`src/lib/permissions.ts:76`) is declared, is
  granted to `finance` (`:103`) — and is **checked nowhere**. `program_staff`,
  who does not hold it, can export the case list.
- The `exported_data` audit action (`src/lib/server/audit.ts:76`) is likewise
  declared and never written. Bulk-exporting a pillar's caseload leaves no
  trace, while opening a single case does.

**Fixed.** New `POST /dashboard/export` requires `data.export` and writes the
`exported_data` audit row; the component asks it first and exports only on a
200, and hides the control entirely when the permission is absent.

The honest limit, which is stated in the endpoint's comment: the export is still
a DOM scrape, so someone determined to keep the rows can copy what is on their
screen. That is true of any rendered page. What this fixes is that the ordinary
act of exporting is now gated and recorded.

Verified: `program_staff` → **403** plus a `permission_denied` audit row naming
`data.export`; `super_admin` → 200 plus an `exported_data` row
(`{"table":"applications","format":"csv","rows":42}`); anonymous → 302 to login.

---

## 7. `acceptApplication` can create a beneficiary in the wrong person's name

**Severity: high.** This is the failure `AGENTS.md` singles out ("a daughter
applying for her mother … every disbursement afterwards is recorded against the
wrong person"), reintroduced through the matching key.

`src/lib/server/apply.ts:521`:

```ts
const phone = subject?.phone?.trim() || submission.phone?.trim() || null;
```

`submission.phone` is `submitted_by_phone` — the **applicant's** number. When
someone applies on behalf of another person and does not supply a separate phone
for the subject (every field on `/apply` except name, contact and story is
optional by design), that number is then used at `:526-533` as the _match key_:

- if the applicant already has a beneficiary record, the mother's case is linked
  to the **daughter's** beneficiary row, and
- if not, a new beneficiary is created carrying the daughter's phone, so the
  next case that daughter files for anyone else matches it too.

The same fallback is applied to `fullName` at `:519`, but there it is harmless —
`applicationSubjects.fullName` is always populated by `createApplication:342`.

**Fixed.** The applicant's phone is used only when the subject _is_ the
applicant. Applying on someone else's behalf with no phone for them now falls
through to the name + date-of-birth match and creates the record with a null
phone rather than a borrowed one.

---

## 8. Legacy volunteer submissions email staff a link to an unrelated case

**Severity: medium.**

`src/lib/server/formSubmit.ts:298-307` routes a `volunteer`-context submission to
`submitVolunteerApplication`, which returns a `volunteer_applications.id` — then
calls `notifyNewSubmission(definition.slug, result)` for **both** branches.

`src/lib/server/notify.ts:52` builds:

```
Open it here: {origin}/dashboard/applications/{result.id}
```

So a volunteer application taken through `/forms/volunteer-application` sends
staff to `/dashboard/applications/<volunteer id>` — either a 404 or, worse, a
completely unrelated assistance case that happens to share the id. The correct
helper, `notifyNewVolunteer` (`notify.ts:69`), builds
`/dashboard/volunteers/{id}` and is only wired to `/volunteer`
(`src/routes/volunteer/+page.server.ts:165`).

**Fixed.** The notification now follows the same branch as the write.

Verified by posting the legacy `/forms/volunteer-application`: the mail is
`New volunteer application — SAF-VOL-2026-0002` from `notifyNewVolunteer`
(linking to `/dashboard/volunteers/…`), not the `notifyNewSubmission` subject
that pointed at `/dashboard/applications/…`.

---

## 9. A contact reply whose email bounces is still stamped as answered

**Severity: medium.** Code contradicts its own docstring.

`src/lib/server/contact.ts` (docstring at the top of `addContactReply`):

> The send happens before the timestamp is written, so a bounced reply does not
> leave the message looking answered.

The send does happen first, and its failure is caught and recorded as
`sentAt: null` — but the stamp at `:151` keys on `isInternal` alone:

```ts
if (!input.isInternal && !message.firstRespondedAt) { … firstRespondedAt … }
```

`emailed` is never consulted. An SMTP failure therefore leaves the message with
a `first_responded_at`, so it drops out of "awaiting a reply" and the response-
time figure counts a reply nobody received.

**Fixed** exactly as described: `(emailed || !shouldEmail)`. A logged phone call
or in-person conversation still stamps — nothing was meant to be sent, so
nothing failed — while an email that did not go does not mark the message
answered.

---

## 10. Public impact counters are keyed on pillar slugs by substring

**Severity: medium.** Breaks §0 ("nothing a non-technical staff member might
want to change is hardcoded").

`src/lib/server/impact.ts:123-127`:

```ts
const forPillar = (slugFragment: string) =>
	Number(byPillar.find((row) => row.slug.includes(slugFragment))?.value ?? 0);

results[METRIC.STUDENTS_SPONSORED] = forPillar('youth');
results[METRIC.ELDERS_CARED_FOR] = forPillar('elder');
```

`pillars.slug` is editable from Configuration. Renaming `youth-education` to
`education` silently zeroes a homepage counter with no error anywhere, and
`.includes` means two pillars containing the fragment resolve to whichever
happens to sort first.

Related, same function: `FAMILIES_SUPPORTED` (`:78-81`) is
`countDistinct(submittedByBeneficiaryId)`, and SQL `COUNT(DISTINCT …)` ignores
NULLs — so every supported case where a caseworker never pressed "link
beneficiary" is invisible to the public figure.

**Fixed** with settings keys rather than a column, so it needs no migration and
stays editable by staff, which is what §0 asks for:
`impact.pillar_students_sponsored` and `impact.pillar_elders_cared_for` hold the
pillar slug, defaulting to the seeded values so existing installations keep
working. Matching is exact, and a slug naming no pillar logs a warning naming
the setting to correct.

The count is now
`count(distinct coalesce('b' || beneficiary_id, 's' || submission_id))`, so a
supported case nobody linked to a beneficiary counts as one family instead of
zero.

**One bug found while testing this fix.** The warning first fired on any pillar
with no _supported cases yet_ — true of a fresh install — which would have cried
wolf on exactly the installations least able to judge it. It now warns only when
the slug matches no pillar at all, which is what a renamed slug looks like.
Confirmed silent against a real database whose slugs are correct.

---

## 11. `/files/[name]` caches private-file rows against its own comment

**Severity: medium.**

`src/routes/files/[name=filename]/+server.ts:243-258` is introduced by

> Public rows are cached; a private row is looked up fresh every time.

but `cached()` wraps the lookup unconditionally, with the 60 s default TTL. The
permission check itself does run per request, so this is not an authorisation
bypass — but for up to a minute after a change:

- a file soft-deleted through `deleteStoredFile` still resolves and streams (the
  bytes are unlinked, so this surfaces as a 404 from `getCachedStats`, or as a
  stale hit if the unlink failed);
- a file whose `pillar_id` was corrected is still checked against the old pillar,
  so the wrong caseworkers are admitted (or the right ones refused).

**Fixed.** The row is read first and cached only when it is public. That needed
a `peek()` on the cache module — a read that does not populate — because
`cached()` commits to storing whatever the loader returns and so cannot express
"decide after loading".

---

## 12. `withReference()` exists to make reference allocation atomic and is never called

**Severity: low-medium.**

`src/lib/server/reference.ts:329-335` documents the hazard precisely —
"two concurrent inserts could read the same maximum, which is not [harmless]" —
and exports `withReference` to close it. Nothing imports it. Every call site
computes the reference and then awaits the insert separately:

`submissions.ts:96`, `contact.ts:175`, `inKind.ts:267`, `volunteers.ts:448,656`,
`apply.ts:337`, `donate/+page.server.ts:292`, `pledges/+page.server.ts:92`.

Today this is survivable: the reads and the inserts are close enough that Node's
microtask ordering keeps them together, and all five reference columns are
`unique` (`schema.ts:729,1333,1510,1820,2386`), so a genuine collision surfaces
as a 500 rather than as two records sharing a number. But the defence is
accidental — inserting any I/O-bearing `await` between the two lines opens the
race for real.

Also in `nextSequence` (`:257-269`): `substr(column, -4)` reads only the last
four characters, so the series silently restarts once a prefix passes
`SAF-XXX-YYYY-9999` in one year.

**Fixed**, both halves.

Reference allocation now happens inside the transaction that consumes it at all
eight call sites. Three (`apply`, `volunteers`, `inKind`) already had a
transaction and the generator simply moved inside it; the other five now use
`withReference`, which had been written for exactly this and called by nothing.

`nextSequence` reads `substr(column, pattern.length + 1)` instead of
`substr(column, -4)`. Verified against SQLite by walking a series past 9999: the
old expression reads `SAF-MED-2026-10000` back as `0000`, so it re-allocates
`10000` forever against a UNIQUE column and the series is stuck; the new one
reached `SAF-MED-2026-10003` over 10,003 inserts with no collision, and still
ignores other years.

Also verified with 12 concurrent `/contact` posts: 12 messages, 12 distinct
references.

---

## 13. Smaller items

All fixed.

- **`recomputeSafeguarding` returns false when the checklist is empty.** Kept
  fail-safe, but the message no longer sends a coordinator hunting for a list
  that does not exist: with zero active checklist items it now says none have
  been set up and names the screen to add them.

- **`toggleCheck` / `verifyCredential` did not validate the route param.** Both
  now guard `Number.isFinite(id)` like the shared `guard()` helper, so a
  non-numeric id is a 404 rather than a `NaN` reaching the insert as a 500.

- **Soft-deleted case documents still rendered.** The applications detail load
  now filters `formSubmissionDocuments.deletedAt` as well as `files.deletedAt`,
  so it agrees with `getApplicationDetail`.

- **`upsertDonor` matched emails case-sensitively.** Normalisation moved inside
  the function (trim + lowercase, on the phone too) rather than relying on all
  three callers to remember. Verified: a donation from `Aster.Real@Example.COM`
  stores `aster.real@example.com`.

- **In-kind photos were unreachable for pillar-scoped staff.** `/files` now
  authorises a private file either as a case document (`submissions.read` plus
  pillar scope, unchanged) or as an in-kind photo (`inkind.read`, checked
  against `in_kind_donation_photos` only on the fallback path). A general-fund
  offer carries no pillar, so every scoped caseworker was refused, and a finance
  user with `inkind.read` but not `submissions.read` was refused outright.

- **`login` audit rows had no user id.** `audit()` takes an optional `userId`
  for the case where `event.locals` cannot know yet, and the login action
  resolves the id from the email. Verified: `login` rows now carry the user id.

- **`auto_vacuum = INCREMENTAL` set after creation is a no-op.** Kept, since it
  does work on a fresh database, but the comment now says plainly that it is
  inert on an existing `local.db` and that the hourly `incremental_vacuum` is
  consequently reclaiming nothing there.

- **Money conversions bypassed `$lib/money.ts`.** All five inline
  `Math.round(x * 100)` sites now go through `toMinor`.

- **No size ceiling on `saveUploadedFile`.** A 10 MB ceiling is enforced in the
  storage layer, matching the per-field limit the dynamic form applied — so
  `/apply`'s documents and the in-kind photos, which never passed through that
  schema, are bounded too. The constant now lives in `upload.ts` and is
  re-exported by `forms.ts` rather than being declared twice.

- **88 `state_referenced_locally` warnings.** Left alone. They are pre-existing,
  none currently misbehave, and touching 47 files to silence them is out of
  proportion to this pass — worth its own change.

---

## What was verified, and how

The fixes were exercised against a running instance backed by a **copy** of
`local.db` (`/tmp/smoke.db`); the real database was never written to. In
addition to the HTTP evidence quoted above:

- 23 zod assertions over the five public schemas, covering unticked (`"false"`)
  and ticked (`"true"`) for every boolean, each consent gate refusing `"false"`,
  `safeToContact` holding "No", and the `hasPriorConviction` tri-state.
- The dynamic-form consent gate end to end: a required checkbox posted as
  `false` is refused with "… is required" and stores nothing; posted as `true`
  it is accepted and stored as a real boolean.
- Every major public page and all 34 dashboard screens return 200 for a
  `super_admin` after the `contentCrud` changes.
- The suspension path in full, including the case that matters most — Better
  Auth **does** let a suspended account sign in again, and the guard catches it
  on the next request, signs them out, redirects to `/login?suspended=1` and
  audits it.

Two of the fixes were themselves wrong on the first attempt and were caught by
this testing rather than by review: the `pillarColumn` name mismatch in #5,
which refused nothing at all, and the false-positive impact warning in #10.
Both are described under their entries.
