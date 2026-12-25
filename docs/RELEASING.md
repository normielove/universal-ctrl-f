# Release and deployment guide

## Local verification

Use Node 24.15 or later on the 24.x line, or Node 26. Run from the repository root.

```sh
npm ci
npm run verify
npm run package
node tests/browser/smoke.mjs chrome archive
node tests/browser/smoke.mjs brave archive
npm run site:test
npm run site:test -- brave
```

The package command rebuilds `dist/`, verifies version alignment, checks permissions, commands, CSP and PNG dimensions, and checks the production file list. It writes a ZIP with sorted entries and fixed timestamps, then decompresses it and compares every byte to the build. Record the printed SHA-256. The archive lives at `releases/universal-ctrl-f-0.1.6.zip`. Both generated output directories and ZIPs are ignored by Git.

The extension and website have separate entry points, build commands and output directories. The website uses relative assets, so it can be served below a repository path. `PRIVACY.md` and `RELEASE_NOTES.md` generate the two public article pages. Keep those files to headings and plain paragraphs. Inter is self-hosted with its license in the website build.

## Publish only when authorized

1. Review `git status`, staged files, public documentation and the author names and email addresses in the history before making the repository public. Choose a project license if you intend to grant reuse rights.
2. Create an empty GitHub repository named `universal-ctrl-f` under the intended owner. Do not initialize it with a README. Copy its actual remote URL.
3. Set the remote with `git remote add origin <copied-remote-url>` and push with `git push -u origin main`. Use `main` as the default branch.
4. Select **GitHub Actions** in **Settings → Pages → Build and deployment**. Check that the CI workflow passed for the current main commit. Run **Website → Run workflow** on main if the first run preceded Pages setup.
5. The automatic Website workflow accepts only a successful push CI run for the current main SHA. A manual main run performs the verification again. The build has read-only repository access. Only the deployment job can write Pages and request an identity token. Only `site-dist/` is uploaded. The deployment uses the [official Pages actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
6. The workflow passes the owner and repository through `SITE_REPOSITORY`. Local builds omit GitHub links unless this variable contains an actual owner/repository pair. Each production site build runs `npm run package` and includes the validated ZIP and its SHA-256 file in `site-dist/downloads/`. Check the Download ZIP button under `#install` and verify the downloaded file against its checksum. The website works before a GitHub Release is published.
7. Use the deployment URL from the workflow. Verify the demo, screenshots, release page and `privacy.html`. Add the confirmed URL with `#demo` to the README and the website field in GitHub's repository settings.
8. Build the ZIP from the release commit. Create and push the annotated tag `v0.1.6` for that commit. In **Releases → Draft a new release**, select the tag, use `RELEASE_NOTES.md` as the description, attach the verified ZIP and its checksum, then review before publishing. GitHub's automatic source archives are different from the extension ZIP.
9. Download the published asset and compare checksums. Repeat the unpacked install test. Treat Chrome Web Store submission as a separate decision. See [the store draft](STORE.md).

For later releases, update package, lockfile and manifest versions together. Update the release notes, policy, changelog, version-specific tests and installation paths before packaging.
