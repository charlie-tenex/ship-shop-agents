# Store agents verification

The review repository starts from the implemented Vercel starter snapshot. The upstream demo login appeared in earlier starter commits. The review history excludes those commits and the configured credentials. Use only synthetic data with this shared reviewer login.

Live verification exposed a case where the analyst searched an empty sandbox before retrieving stock and sales. The workflow now checks for the required datasets before offering command execution. Regression tests distinguish a failed request from a successful empty response.

Store reads and Sandbox calculations use the real services. Return write tests use simulated services to verify retry behavior without filing a real return. See the [architecture](../1-docs/architecture/ARCH-store-agents.md) for recovery limits.

Repeated live questions exposed inconsistent generated Python even after successful reads. The two common product rankings now use a fixed Sandbox command. Verification exercised stock-only, returns-only, combined and missing-input cases in Sandbox.
