# Ship It Shop

This Next.js storefront extends the Vercel certification starter. The robot in the header opens shopping chat. Employees use a separate chat at `/admin`. The two assistants share catalog tools and AI Elements components. Only employees can query operations data or run calculations. Only the shopping assistant can initiate a return.

## Run locally

Use Node.js 24 or 26, Python 3 and Bash for ranking tests, pnpm 11 or later, and a Vercel account with permission to create or link a project, AI Gateway credits and Sandbox.

```sh
pnpm install --frozen-lockfile
pnpm dlx vercel login
pnpm dlx vercel link
pnpm dlx vercel env pull .env.local
```

For an independent review, check out `main`. At `vercel link`, select your own scope, decline linking an existing project and create a Next.js project from the repository root. Alternatively, link an existing project you can access. Before pulling, configure the four server settings below in your own project under Settings → Environment Variables for Development, Preview and Production. Obtain the store values privately from the assignment owner. Use your own staff password for an isolated review and generate a fresh session secret. Enable Gateway access and Sandbox in your scope. Never copy another project’s OIDC token.

Check the table below and fill any missing local values privately before running `pnpm dev`. Open [the storefront](http://localhost:3000) and [admin login](http://localhost:3000/admin). A working catalog alone does not confirm access to AI Gateway. Renew the local OIDC token every 12 hours. Back up local-only values privately before pulling again.

## Configuration

| Name | Purpose |
| --- | --- |
| `API_BASE_URL` | Store API root supplied by the assignment. Keep the original value. |
| `BYPASS_SECRET` | Server-only access to the store API. Use the original assignment value. |
| `ADMIN_PASSWORD` | Use the assigned demo password only on the certification demo. Choose an independent secret for any other deployment. Only the login action checks it. |
| `SESSION_SECRET` | Use a random 32-byte secret, for example from `openssl rand -hex 32`. Rotation invalidates sessions and stream links. |
| `VERCEL_OIDC_TOKEN` | Vercel supplies this credential for Sandbox and AI Gateway. Pull it locally after linking. |
| `AI_GATEWAY_API_KEY` | Optional funded Gateway credential instead of OIDC for model access. Sandbox still needs Vercel authentication. |
| `NEXT_PUBLIC_SITE_URL` | Optional public origin used in metadata. |

Set the four server settings in each deployment environment. Vercel secrets hidden after creation must be supplied separately for local work. Keep credentials out of Git, client variables and chat. The demo uses a shared staff password and a shared staff notebook. Use synthetic store data only.

## Verify

```sh
pnpm dlx tsx --test lib/*.test.ts
pnpm exec tsc --noEmit
pnpm build
pnpm start
```

- Ask for bottles. Open a result, check the price against its product page, ask for its stock and refresh during streaming. Expect one reply per turn.
- Try an invalid product and an unknown order. Verify the chat doesn't claim success. Use only an approved test order for a full return. Inspect separate notification, authorization and filing steps in Vercel Workflows. The starter simulates notification in its server log.
- Sign in at `/admin`. Compare open urgent tickets, recent returns and inventory to the store API. Ask which low-stock products sold most, then rank product return rates over the same dates. Expand the Sandbox panel to check commands, results and any limits.
- Ask the admin assistant to remember a reporting preference, start a new chat, and check that it applies the preference while fetching fresh data. Sign out and check both the page and API restrict access.

## Deploy

Connect the repository to the intended Vercel project. Pull requests create previews. Deploy a reviewed revision with `pnpm dlx vercel deploy --prod`. Verify the build, URL, product data and both chats after deployment. A new production deployment from the default branch replaces any CLI deployment. Use Vercel's deployment history to roll back to a verified revision.

See [agent architecture](1-docs/architecture/ARCH-store-agents.md) for data boundaries and recovery behavior.

## Review checklist

| Behavior | Implementation | Verification |
| --- | --- | --- |
| Catalog discovery, stock, prices and links | `lib/tools.ts`, `components/agent-chat.tsx` | Browse an unfiltered page, narrow by category, open a detail and compare price and inventory. |
| Recovery | `lib/chat-http.ts`, `lib/chat-context.ts` | Refresh mid-turn and compare the replay with the original stream. Modified and cross-role handles must fail. |
| Background returns | `lib/agent.ts`, `lib/workflows/return-flow.ts` | Reject in-flight and cancelled orders. With simulated writes, fail filing once and count one notification, one authorization and two filing attempts. |
| Staff access | `proxy.ts`, `lib/admin-auth.ts` | Check redirects, signed session expiry, logout and API denial without a valid cookie. |
| Reporting | `lib/workflows/admin-chat-flow.ts` | Compare date filters and pagination to source responses. Inspect the actual calculation in the expandable output. |
| Memory and isolation | `lib/sandbox.ts` | Verify a fresh session recalls preferences and re-reads the store. Check that the calculation user cannot read the preferences file. |
