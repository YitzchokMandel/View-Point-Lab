# Tralo

Accounts, login and payments for Tralo.

## Start the site

1. Open a terminal in this folder.
2. The first time on a new computer, run `npm install`. Then copy `.env.example` to `.env.local` and fill in
   `BETTER_AUTH_SECRET`. (On the computer where this was built, both are already done.)
3. Run `npm run dev` and open http://localhost:3000

`npm run dev` starts `server.mjs`, a small server of our own around Next.js. It keeps the lines open that make shared
boards update at once. After changing `next.config.ts` or `server.mjs`, stop the site and start it again.

Emails are not really sent yet. They appear in the terminal, so copy password-reset links from there.

## Turn on test payments

Everything is free for now: no plans, no prices, all features open. To bring back paid plans, first set `PAYMENTS_ENABLED` to `true` in `src/config/plans.ts`.
No real money moves in test mode.

1. Create a free account at https://dashboard.stripe.com and stay in test mode (Stripe also calls it a sandbox).
2. Copy the **secret** test key (starts with `sk_test_`) into `.env.local` as `STRIPE_SECRET_KEY`.
3. Install the Stripe CLI: run `winget install Stripe.StripeCli`, then open a new terminal.
4. Run `stripe login`, then keep this running in a second terminal:

   ```
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

5. It prints a value starting with `whsec_`. Put it in `.env.local` as `STRIPE_WEBHOOK_SECRET`.
6. Restart `npm run dev`.

Pay with card `4242 4242 4242 4242`, any future date and any CVC. Card `4000 0000 0000 0002` is always declined.
If a payment goes through but the plan doesn't change, check that `stripe listen` is still running.

Never share the keys in `.env.local` or put them in a chat, an email or GitHub.

## Change things

| What | Where |
| --- | --- |
| Plans, prices, what a one-time payment buys | `src/config/plans.ts` |
| Who can see and change what: owner, editor, viewer | `src/lib/board-access.ts`, `src/config/roles.ts` |
| Pop-ups about changes on shared boards | `src/lib/changes.ts` |
| Instant updates on shared boards (WebSockets) | `server.mjs`, `src/lib/live.ts`, `src/app/(member)/boards/live-updates.tsx` |
| Boards, lists and cards | `src/lib/boards.ts`, `src/app/(member)/boards` |
| Sharing: giving roles, asking, declining and blocking | `src/lib/sharing.ts`, `src/app/(member)/people` |
| Labels, checklists and due dates | `src/lib/card-details.ts`, `src/lib/due.ts` |
| Icons, stickers and label colors | `src/config/looks.ts`, and `src/components/look.tsx` for icons |
| Board photos | `src/config/covers.ts` and `public/covers` (keep `CREDITS.md` up to date) |
| Confetti, sounds and progress | `src/lib/fun.ts` |
| Colors | the top of `src/app/globals.css` |
| Email wording | `src/lib/auth.ts` |

When you add something that changes a shared board, call `record()` from `src/lib/changes.ts`, or `ring()` from
`src/lib/live.ts` if it needs no pop-up. Otherwise other people only see it after up to a minute.

When you build a real paid feature, check access on the server with `getAccess(user.id)`. Hiding a button is not enough.

After changing `src/db/schema.ts`, run `npm run db:generate`. The site updates the database when it starts.

## Before launch

- [ ] Real plan names, prices and features
- [ ] An email service, connected in `src/lib/email.ts`. Password resets need it.
- [ ] Consider turning email confirmation on (`requireEmailVerification` in `src/lib/auth.ts`). While it's off, a typo in
      an email address means that person can't reset their password.
- [ ] Hosting with HTTPS, with `APP_URL` set to the real address and a new `BETTER_AUTH_SECRET`
- [ ] A host that supports WebSockets and keeps one server running all the time. "Serverless" hosts don't. Run only one
      copy of the site: a change made on one copy wouldn't ring people connected to another.
- [ ] A hosted database with backups. The current one is a file, `data/tralo.db`, and most hosts don't keep files.
      It also holds the pictures people upload (up to 100 each), so leave room for them.
- [ ] Turn the login limit back on (`rateLimit` in `src/lib/auth.ts`). It's off, so anyone can keep guessing passwords.
- [ ] Set Better Auth's `advanced.ipAddress` option for your host, so login limits can't be dodged with a fake address
- [ ] Live Stripe keys, and a webhook in the Stripe Dashboard pointing to `/api/stripe/webhook` with these events:
      `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`,
      `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`
- [ ] Decide how to handle sales tax and payment disputes
- [ ] Terms, privacy and refund pages

## Checks

`npm test`, `npm run typecheck` and `npm run build`
