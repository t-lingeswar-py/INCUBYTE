# Test Report

## Local verification

| Check | Result |
| --- | --- |
| Prettier format check | Passed |
| Backend ESLint | Passed |
| Frontend ESLint | Passed |
| Backend unit/route/service tests | 37 passed |
| Frontend tests | 7 passed |
| Backend TypeScript/build | Passed |
| Frontend TypeScript/Vite build | Passed |
| Prisma migration deployment | Passed against PostgreSQL 16 |
| PostgreSQL integration suite | 2 passed |
| Competing booking oversell test | Passed |
| Competing cancellation restoration test | Passed |

## GitHub Actions

Assessment commit `24276fa` passed in GitHub Actions run [48972490363](https://github.com/t-lingeswar-py/INCUBYTE/actions/runs/48972490363). It ran migrations, Prisma validation, formatting, linting, backend unit tests, PostgreSQL concurrency tests, frontend tests, and both builds.

The explicit trigger commit `4a37db1` also passed in GitHub Actions run [48972603329](https://github.com/t-lingeswar-py/INCUBYTE/actions/runs/48972603329).

The workflow run status is also recorded in this repository's verification report.

## Backend dependency audit

The initial backend audit reported 22 advisories:

- 18 moderate
- 4 high
- 0 critical

The 18 moderate advisories are associated with the Jest 30 test-tooling dependency tree, including `glob`, `minimatch`, `test-exclude`, and Jest packages.

The 4 high advisories are associated with Prisma 6 CLI dependencies:

- `deepmerge-ts` GHSA-ggr8-5vv4-36mx: stack exhaustion when merging recursive object graphs
- `effect` GHSA-7589-6fvf-x4pw: ReDoS in `Schema.TemplateLiteral` compiled regex

The only npm-proposed resolution is Prisma 7.10.1, a major upgrade. `npm audit fix --dry-run` and `npm audit fix` both left the 22-advisory result unchanged. A Prisma major upgrade was not applied because it was not first tested in isolation against Prisma schema generation, migrations, and the complete test suite.
