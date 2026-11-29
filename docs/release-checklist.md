# v1.0 release checklist

Before publishing a release:

- [ ] Pull request build passes (PHP, editor and hosted tests, WASM/native comparison, production build).
- [ ] Example recipes render in every layout and fixture.
- [ ] Hosted browser smoke test passes against the production bundle.
- [ ] Review public fixtures for personal information and credentials; confirm distribution licence and attribution before inviting external contributions.
- [ ] Manually check desktop and mobile onboarding, dark mode, offline reload, ZIP round trip, folder save conflicts, and image capture.
- [ ] Merge to main; verify the GitHub Pages deployment and installed PWA update.
- [ ] Publish the GitHub release/tag v1.0.0 and update the changelog from release candidate to released.

The release does not require a LaraPaper server or Docker. Do not clear workspace data during update testing without a backup.
