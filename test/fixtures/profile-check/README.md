Page profiles that are wrong, for `test/profile-check.test.ts`: each is copied as `.wkd.json` into a copy of
`test/fixtures/profile-repos/cascade.nvim`. They do not live in `profile-repos`, whose every repository is built
into a site by `pnpm test:browser` and must stay valid.

- `no-version.wkd.json`: no `"version": 1` (validateProfile)
- `unknown-command.wkd.json`: a `core.command` the vimdoc does not define (checkProfileAgainst)
