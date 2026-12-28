# Project Identity

## Project Name & Purpose

`dsh-billing-pill` is a DeepSeek Harness (DSH) plugin
that shows an estimated cost for the current Session (main Session plus all
descendant subagent Sessions) beside the composer statistics. Its dialog breaks
costs down by provider/model, peak/off-peak period, and token bucket. On Windows
it also shows account balance and a tracked total-spend view in the title bar.

The cost is an estimate based on DeepSeek's official CNY list prices and is
not an official bill or actual account deduction. The plugin requires DSH
`^0.3.0-rc.4`; building, linting, and testing require Node.js `>=22.13`.

## Nature

This repository is a single DSH plugin with a Node Host and a browser client.
It is not a multi-language example collection.

- Host code in `src/index.js`, `src/host/`, and `src/shared/` registers the
  `sessionBilling` Session projection as a pure fold over Session logs. Pricing,
  the holiday calendar, and projection state/view/schema modules live under
  `src/host/`.
- Browser code in `src/client/` renders the cost pill/dialog and title-bar UI.
  React and ReactDOM are injected by DSH through `src/client/runtime.js`.
- `lib/client.js` is the esbuild browser bundle; `src/client/money/` contains
  the exact decimal arithmetic and `src/client/storage/` holds local ledgers.
- `test/` uses Node's built-in `node:test`.

## Key Rules

- **All changes go through feature branches.** Never commit or push to `master`.
  Git workflow rules are enforced globally by the DSH `dsh-git-workflow-guard`
  plugin; do not duplicate them in this file.
- **[README.md](./README.md) is the billing source of truth.** Official prices,
  peak/off-peak windows, holiday data (2026-2027), retry folding, exclusions,
  and known over/under-estimation limits are documented there. Update tests and
  README together with any pricing, calendar, or billing-rule change.
- **Never silently price unknown models or providers.** Only the official
  DeepSeek routes use the CNY price table; other routes show as unpriced.
  Preserve the distinction between an estimate and official billing.
- **Keep the projection a pure fold.** Usage from `assistant/message` and
  `assistant/attempt` replaces the same `turn + step` sample until a retry
  starts; route comes from `request/context` or message source; peak/off-peak is
  fixed at attempt start. The projection stores only token buckets; the view
  computes integer cost units (`1e-8` CNY), and the client does no floating-point
  money math.
- **Use exact decimal arithmetic.** Keep `BigInt` decimal handling for raw wallet
  strings, accumulation, calibration, and manual ledger amounts. Do not replace
  it with displayed two-decimal values or JavaScript floating point.
- **Persist only through the documented local schemas.** The balance tracker and
  spent ledger use the `dsh-billing-pill:balance-tracker:v1` and
  `dsh-billing-pill:spent-ledger:v1` localStorage keys; the legacy
  `dsh-session-billing:balance-tracker:v1` and
  `dsh-session-billing:spent-ledger:v1` values are read once and migrated on
  the next write. Changing their shape requires an explicit migration.
- **Never hand-edit `lib/client.js`.** Run `npm run build` after changing
  `src/client/` and include the rebuilt artifact. Only `src/client/index.js`
  calls `globalThis.__ModuleLoader__.load`; `package.json` must keep exporting
  `./client` from the bundle.
- **Respect the documented limits.** Seeded fork Sessions currently over-count
  inherited usage; do not present results as reconciled official history. The
  Windows title-bar UI depends on the DSH Windows host.
- **Build and lint tools are development dependencies only.** An installed tgz
  already contains `lib/client.js`; `esbuild`, ESLint, Prettier, Knip, and the
  other checks are installed only for development and CI.
- **CI is strict.** The lint workflow runs 17 checks plus `all-checks`; see
  [CI checks](./.github/docs/ci/ci-checks.md). Fix code or docs instead of
  weakening `.lintrc`. The top-level `cspell.words` list holds project,
  tooling, and editor identifiers; add terms only for real spelling failures.

## Directory Structure

The tree lists every repository file (excluding `.git/`, `node_modules/`, and local temporary caches) with a brief purpose for each file.

<!-- editorconfig-checker-disable -->
```text
dsh-billing-pill/
├─ .editorconfig  # EditorConfig rules: UTF-8, LF, 2-space indent; Markdown keeps trailing spaces and GPL LICENSE indentation is unchecked.
├─ .gitignore  # Git ignore rules for dependencies, caches, local build/test artifacts, environment files, and OS/IDE files.
├─ AGENTS.md  # This agent-facing repository guide and file map.
├─ CODE_OF_CONDUCT.md  # Contributor Covenant code of conduct.
├─ CONTRIBUTING.md  # Contribution guide covering local development, branch/commit flow, and PR requirements.
├─ cordis.patch.yml  # DSH bundle load declaration for this plugin.
├─ LICENSE  # GNU General Public License v3 legal text.
├─ package-lock.json  # npm lockfile for the development, build, and lint toolchain.
├─ package.json  # npm/DSH manifest: exports, build/test scripts, lint tooling devDependencies, bundle and client metadata.
├─ README.md  # Primary Chinese documentation; it is the functional source of truth.
├─ requirements-dev.txt  # Pinned Python tooling used by the lint workflow (yamllint).
├─ requirements.txt  # Pinned Python tooling used by the lint workflow (semgrep).
├─ SECURITY.md  # Security policy and vulnerability reporting guidance.
├─ .github/
│  ├─ dependabot.yml  # Dependabot update config for npm, pip, and GitHub Actions.
│  ├─ PULL_REQUEST_TEMPLATE.md  # Pull request description template.
│  ├─ docs/
│  │  └─ ci/
│  │     └─ ci-checks.md  # Chinese reference for the active CI jobs and their rules.
│  ├─ ISSUE_TEMPLATE/
│  │  ├─ bug_report_en.md  # English bug report issue template.
│  │  ├─ bug_report_zh.md  # Chinese bug report issue template.
│  │  ├─ config.yml  # Issue template chooser configuration.
│  │  ├─ feature_request_en.md  # English feature request issue template.
│  │  └─ feature_request_zh.md  # Chinese feature request issue template.
│  └─ workflows/
│     ├─ lint.yml  # GitHub Actions lint workflow: 17 checks plus the all-checks summary gate.
│     └─ publish.yml  # GitHub Actions npm publish workflow triggered by v* tags using NPM_TOKEN.
├─ .lintrc/
│  ├─ data-formats/
│  │  └─ yaml/
│  │     └─ issue-config.schema.json  # JSON Schema for GitHub Issue template chooser configuration.
│  ├─ docs/
│  │  ├─ vale.ini  # Vale prose-quality configuration for Markdown documentation.
│  │  └─ markdown/
│  │     └─ .markdownlint.json  # markdownlint configuration used by CI and the VS Code Markdownlint extension.
│  ├─ frontend/
│  │  ├─ biome.json  # Strict Biome lint/format configuration and ignore rules.
│  │  ├─ knip.json  # Knip configuration for unused files, dependencies, exports, and dead code.
│  │  ├─ javascript/
│  │  │  └─ eslint.config.js  # Strict ESLint 10 flat configuration for JavaScript sources and tests.
│  │  └─ prettier/
│  │     └─ .prettierrc  # Prettier formatting configuration shared by JS, JSON, Markdown, and YAML.
│  ├─ general/
│  │  ├─ .ls-lint.yml  # ls-lint file and directory naming rules.
│  │  ├─ .yamllint.yml  # yamllint rules used by both YAML CI jobs.
│  │  └─ cspell.json  # CSpell configuration: project/tooling word list, Markdown overrides, and gitignore-based ignores.
│  ├─ git/
│  │  └─ .commitlintrc.cjs  # Commitlint Conventional Commits rules, including strict 100-character line limits.
│  └─ security/
│     ├─ .gitleaks.toml  # Gitleaks secret-scanning rules and narrow allowlist.
│     ├─ .licensed.yml  # Licensed policy: npm dependencies only, with an allowlist of permissive licenses.
│     ├─ .semgrep.yml  # Custom Semgrep rules for JavaScript/TypeScript security checks.
│     └─ .trivyignore  # Trivy vulnerability ignore list; currently no vulnerabilities are ignored.
├─ .vscode/
│  ├─ extensions.json  # Recommended VS Code extensions.
│  └─ settings.json  # VS Code settings for schemas, cSpell, Markdown, JavaScript formatting, ESLint, and YAML.
├─ assets/
│  └─ icon.svg  # Plugin icon exported as package subpath "./icon".
├─ lib/
│  └─ client.js  # Generated single-file browser bundle from npm run build; never edit by hand.
├─ locale/
│  ├─ en.json  # English plugin-list and detail metadata.
│  └─ zh.json  # Chinese plugin-list and detail metadata.
├─ scripts/
│  └─ build-client.mjs  # esbuild CLI wrapper that bundles src/client/index.js into lib/client.js and adds a generated-file banner.
├─ src/
│  ├─ index.js  # Host entry: exports inject, apply, pricing/calendar/projection helpers, and legacy public constants.
│  ├─ client/
│  │  ├─ constants.js  # Plugin id, namespace, and balance polling/debounce timings.
│  │  ├─ index.js  # Loader adapter; the only module that calls globalThis.__ModuleLoader__.load.
│  │  ├─ plugin.js  # Browser apply: i18n, styles, balance runtime, account-ui refresh, and two slots.
│  │  ├─ runtime.js  # DSH-injected React/ReactDOM bindings, hooks, createElement, and createPortal.
│  │  ├─ i18n/
│  │  │  ├─ en.js  # English billing, balance, and total-spend strings.
│  │  │  └─ zh.js  # Chinese billing, balance, and total-spend strings.
│  │  ├─ model/
│  │  │  └─ billing.js  # Display rates, token/period ordering, money formatting, subagent discovery, and route merging.
│  │  ├─ money/
│  │  │  ├─ decimal.js  # BigInt decimal parsing, addition/comparison, truncation/formatting, and user-amount validation.
│  │  │  └─ wallets.js  # Merges recharge and bonus wallets by currency and builds display text.
│  │  ├─ state/
│  │  │  └─ balanceRuntime.js  # Single balance snapshot: merged refreshes, auto accumulation, calibration, debounce, and backoff.
│  │  ├─ storage/
│  │  │  ├─ balanceTracker.js  # Reads/writes auto-accumulated spend under dsh-billing-pill:balance-tracker:v1.
│  │  │  ├─ decimalJson.js  # Serializes/restores decimal {units, scale} values as JSON.
│  │  │  └─ spentLedger.js  # Reads/writes manual entries and calibration offsets under dsh-billing-pill:spent-ledger:v1.
│  │  ├─ styles/
│  │  │  ├─ cost.js  # Styles for the cost pill, detail panel, and total-spend editor.
│  │  │  ├─ installStyles.js  # Mounts and removes the plugin stylesheet.
│  │  │  └─ titlebar.js  # Inline title-bar balance styles and total-spend button CSS.
│  │  └─ ui/
│  │     ├─ coinIcon.js  # Shared coin icon for cost and total-spend UI.
│  │     ├─ cost/
│  │     │  ├─ billingSummary.js  # Pure helpers for usage fingerprints, child views, cost aggregation, and pill labels.
│  │     │  ├─ bucketRow.js  # Renders one token-bucket row: tokens × unit price = amount.
│  │     │  ├─ costDialog.js  # Portal dialog showing the full cost breakdown.
│  │     │  ├─ routeBlock.js  # Renders a route peak/off-peak breakdown and unpriced warnings.
│  │     │  ├─ sessionCostPill.js  # Composer cost pill that reads main/subagent projections and sums costs.
│  │     │  ├─ useBillDialog.js  # Cost dialog open/close, outside click/Escape handling, and focus management.
│  │     │  └─ useBillingSync.js  # Effects that refresh missing projections and request balance refreshes after usage changes.
│  │     ├─ ledger/
│  │     │  ├─ ledgerDialog.js  # Total-spend editor dialog for DeepSeek calibration and other manual entries.
│  │     │  └─ ledgerForm.js  # Ledger draft initialization, validation, and save result helpers.
│  │     └─ titlebar/
│  │        ├─ titlebarSlot.js  # Finds the mount point after the Windows title-bar menubar inside its shadow root.
│  │        └─ titlebarBalance.js  # Title-bar balance/total-spend text and button, portal, polling, and accessibility status.
│  ├─ host/
│  │  ├─ calendar.js  # 2026/2027 statutory holidays and Beijing-time peak/off-peak period rules.
│  │  ├─ plugin.js  # Host plugin: injects sessionProjections and registers the billing projection.
│  │  ├─ pricing.js  # Official CNY price table, route splitting, model aliases, and price lookup.
│  │  └─ projection/
│  │     ├─ index.js  # billingProjection definition: key, stateVersion, schema, init/apply, and view.
│  │     ├─ fold.js  # Pure foldEvent handling request/context, step/start, retries, and usage replacement.
│  │     ├─ schemas.js  # Minimal runtime validation for stateSchema and viewSchema.
│  │     ├─ state.js  # Initial projection state, token-bucket validation, equality/addition/sum, and route adjustments.
│  │     ├─ usage.js  # Assistant usage extraction, route-key construction, and message-source parsing.
│  │     └─ view.js  # viewState: prices routes in integer cost units and caches route references.
│  └─ shared/
│     └─ billing.js  # Shared projection key, precision constants, token buckets, and public API map.
└─ test/
   ├─ billing.test.mjs  # Tests Beijing peak windows/holidays, token pricing, aggregation, replacements, retries, route switches, and projection behavior.
   ├─ client-bundle.test.mjs  # Smoke-tests that the built client registers one lazy DSH factory and mounts cost/title-bar slots.
   ├─ client-model.test.mjs  # Tests formatting, subagent traversal, route aggregation, BigInt decimal math, wallet summaries, and storage round-trips.
   ├─ host-plugin.test.mjs  # Checks apply registers the sessionBilling projection and preserves the inject contract.
   └─ manifest.test.mjs  # Checks package exports resolve to shipped files and manifest consistency.
```
<!-- editorconfig-checker-enable -->

## Development Commands

```bash
npm install
npm run build   # rebuild lib/client.js after changing src/client/
npm test        # pretest builds, then runs billing/client/bundle/manifest tests
npm pack        # prepack builds; verifies the runtime package contents
```
