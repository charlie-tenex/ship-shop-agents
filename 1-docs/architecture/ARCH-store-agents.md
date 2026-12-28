# Store agent architecture

The [shared panel](../../components/agent-chat.tsx) uses AI Elements and a WorkflowChatTransport. A shopping turn goes to `/api/chat`. A staff turn goes to `/api/admin/chat`. The [HTTP boundary](../../lib/chat-http.ts) accepts text history, rejects system messages and selects the workflow by route. Tool registration stays on the server. Product cards use the starter's ProductCard and currency formatter.

## Execution and recovery

A signed, expiring stream handle identifies each run. The staff handle also requires the same signed login session for replay. The browser saves a shopper's pre-response transcript and handle in tab storage, then replaces them with the completed transcript. A reload replays the pending answer from the start. A dropped connection resumes from the number of UI chunks already received. Disabling tab storage prevents refresh recovery. Staff conversations remain in memory in the browser.

Both [workflows](../../lib/workflows) use AI SDK WorkflowAgent with a Gateway model identifier. The SDK retries transient model calls. Store reads run as durable steps. Failed stock lookups preserve product information. Model and tool failures are surfaced without raw upstream errors.

The [shopping tool](../../lib/agent.ts) checks the order and starts a separate return workflow. A 24-hour hook key guards duplicate starts per order. Acknowledgment means the request entered processing. Notification, preauthorization and filing have separate checkpoints. Completed steps are skipped on retry. An upstream write that succeeds but loses its response before the checkpoint still needs provider-level idempotency for an exactly-once guarantee.

## Staff analysis

The [sandbox](../../lib/sandbox.ts) is a named persistent Vercel environment per deployment tier with outbound networking disabled. The application loads up to 20 shared notes and sends them as untrusted context. The save tool locks and replaces the notes file. Notes should contain preferences or corrections only.

Each analysis uses a temporary Linux user. Back-office tools write fresh JSON into its home and return bounded samples, filenames and metadata to the model. The shell runs as that user with bounded time and output. The app removes the temporary user and its home in a final workflow step. No API credentials are supplied to commands. A cleanup failure requires checking the run and sandbox before reuse.

The app relies on the starter's demo order ID and shared staff access model. A production retail service would also need customer ownership verification, individual staff identities and provider-side idempotency.

Ticket reads omit the customerEmail field before sampling or Sandbox storage. The notebook preserves complete JSON entries. For inventory reports, the latest explicit product ID preference controls a product list and inline ID annotations based on current stock rows. Other free-form preferences inform the model. A restored shopping transcript derives its incomplete-answer warning from the final message.

The staff workflow restricts the model’s available tools at each step. Sandbox calculations require a completed dataset in this turn. Low-stock sales rankings require inventory and sales files. Return rates require returns and sales files. A lookup error ends the calculation and leaves the model to explain the failure. A file with zero rows remains valid.

For recognized inventory and sales comparisons or return-rate questions, rankProducts runs a fixed Python join inside the per-turn Sandbox. It reports up to 15 products per ranking and displays the executed command. General analysis still uses the bash tool. Other phrasing depends on model tool selection, with the same first-step restriction on shell access.

Return-rate follow-ups inherit decision and status from recent user requests. A fresh report resets both. The Sandbox matches sales and returns by store-provided dates and labels each decision and status separately. Mismatched periods, conflicting reads of one scope and oversized reports fail explicitly. Ask for fewer products or periods when output exceeds the command limit.
