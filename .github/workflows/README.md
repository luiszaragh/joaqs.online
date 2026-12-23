# Workflows

Path-filtered workflows deploy; `ci.yml` guards. One least-privilege OIDC role
per credentialed job, no long-lived AWS keys anywhere. DECISIONS.md #21.

| File | Trigger | Does |
|---|---|---|
| `ci.yml` | every push to main and every pull request | gitleaks (history), no ignored file tracked, no photo metadata, résumé PDF text scan; Astro build, link checks, `npm audit` for the site (advisory); Lambda syntax, logic tests and `npm audit` (blocking) |
| `site.yml` | `site/**` or `scripts/corpus/**` on main | **build** → **publish**: upload with cache headers, invalidate, delete old files, smoke test → Lighthouse (advisory) |
| `infra.yml` | `infra/**` | fmt, validate, tflint, checkov → **plan**, as a comment on a pull request and on the run's Summary page on main → **approval** → **apply** exactly that plan → smoke test |
| `lambda.yml` | `lambda/**` on main | **package** → **publish**: `UpdateFunctionCode`, compare the hash, ask `/api/chat` a question through CloudFront |

## Roles

| Role | Assumed by | Subject claim | Can do |
|---|---|---|---|
| `joaqs-online-site-deploy` | `site.yml` publish | `…:ref:refs/heads/main` | write the site bucket, invalidate one distribution |
| `joaqs-online-infra-plan` | `infra.yml` plan | `…:pull_request` and `…:ref:refs/heads/main` | read the account, hold the state lock |
| `joaqs-online-infra-apply` | `infra.yml` apply | `…:environment:production` | write the stack |
| `joaqs-online-lambda-deploy` | `lambda.yml` publish | `…:ref:refs/heads/main` | update the chat function's code, nothing else |

Subject claims carry GitHub's immutable owner and repository IDs, see
`infra/modules/cicd/infra-roles.tf`. **Declaring `environment:` on a job changes
its subject claim**, which is why the apply role trusts
`…:environment:production` and not a branch.

## One-time setup

None of this can be created by Terraform; all of it is on GitHub's side.

1. **The `production` Environment.** Settings → Environments → `production`.
   Tick **Required reviewers** and add yourself: without it the Environment
   approves instantly and the gate is decorative. Set **Deployment branches** to
   `main` only: a branch can edit the workflow file, but not this rule. The name
   must match `var.apply_environment` in `infra/variables.tf`.
2. **`CLOUDFLARE_API_TOKEN_READONLY`**, a repository secret: a new Cloudflare
   token with `Zone → DNS → Read` and `Zone → Zone → Read` on this zone only.
   Plans use it, so code on a branch never holds a token that can edit DNS.
   Create it before opening a pull request that touches `infra/`: without it the
   plan stops, because the only other token can edit DNS.
3. **`CLOUDFLARE_API_TOKEN`**, a secret **of the `production` Environment**:
   `Zone → DNS → Edit` and `Zone → Zone → Read`. Once it is there, delete the
   repository secret of the same name, so that only an approved apply can read it.

**The first run on main after the plan role starts trusting main** cannot make
a preview, because that trust is itself waiting to be applied. The plan job
fails and nothing is applied. Start `infra` by hand from main once, with "Skip
the plan preview" ticked. The pull request's plan comment is what to read before
approving that one run.

## Rolling back

Open the last good run of `site` or `lambda`, choose its **publish** job and
re-run that job alone. It ships the files that run built, for 30 days. Then
revert the commit, or the next deploy brings the problem back. Infrastructure is
rolled back by reverting the commit and approving the new plan.

## Conventions

- **Every action is pinned to a full commit SHA**, with its exact version beside
  it. A tag is a movable pointer, and some of these jobs hold credentials to a
  live AWS account.
- **A job that runs npm never has `id-token: write`.** Any of several hundred
  packages could otherwise ask AWS for credentials. One job builds and uploads an
  artifact; another, which runs no package code, publishes it.
- **`permissions: {}` at the workflow level**, with each job opting into exactly
  what it needs. The default is nothing. Every job has a timeout.
- **Downloaded tools are checked against a SHA-256** before they run.
- **The plan job refuses pull requests from forks and from Dependabot.** GitHub
  restricts both already, but relying on that alone puts the safety in someone
  else's default rather than in this file.
- **Checkov findings are triaged, never suppressed silently.** Each skip in
  `infra/` carries the reason inline. New findings fail the build.

## Keeping it current

`dependabot.yml` proposes updates every Monday for the actions, the npm packages,
the Terraform providers, checkov and pypdf. It cannot see a version inside an
`env:` block, so look at these by hand every few months: gitleaks and lychee
(`ci.yml`), Terraform and tflint (`infra.yml`), Lighthouse (`site.yml`), and the
`ubuntu-24.04` runner image everywhere.
