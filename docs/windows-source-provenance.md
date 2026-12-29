# Yumi on Cloudflare

On December 29, 2026, the HTML at [the Vietnamese home page](https://yumi.dieppie.id.vn/vi) and [the English home page](https://yumi.dieppie.id.vn/en) matched the saved R16 files byte for byte. That check covered those two pages only.

## Web release

The original R16 ZIP contained 682 files. Its SHA-256 was `78816832f661075e343fbf6250dcfc162f016f5cbef67e03acf6e61240ddc1f3`. All 682 files matched the local copy. Git includes 504 of them in `web/deployed-r16-sanitized/`, including the Pages Worker at `_worker.js`.

Don’t deploy this directory as it stands. The 178 omitted files include dictionary data, topic files, images and other media whose redistribution rights remain unclear. The [Windows inventory](../manifests/windows-source-inventory.json) lists paths and hashes. Restore missing assets only from an authorized copy of the original ZIP. Keep the schema, index, attribution and OFL font notices with the files they describe.

The [editable frontend](recovered-source-20261215.md) predates R16. The scripts in `web/release-overlays/` apply later changes to specific builds. Several require the original ZIPs and QA records. The restored R9 script looks for a sibling `write-guard/` directory. R13 derives the label change from the R12 chunk and checks its hash. We haven’t rerun the full release sequence.

## API and identity

For the original Worker and Java files, use commit `155c202`. The hashes below refer to that snapshot. Later edits to the source in Git don’t change the deployed services.

The R11 API Worker is in `workers/private/worker.mjs`. Its SHA-256 is `73261f114dd7bfd4c54eb65019332abc4a13da9a74b0d622868312d8f745e05b`.

The Java Identity service in `backend/identity/` comes from commit `613890438c8e8d8ee0cdf09f93fdafd70fe83b41`. The repository includes all production code and 39 of the 41 tracked files. Two tests used URLs with credentials that we couldn’t confirm were fake. The candidate JAR had SHA-256 `0e393600b0954b430253cc64452bb24727da677ac1ad72f87546ccac9ecef100`.

See [the Mac inventory](mac-live-source-provenance.md) for Learner and the origin adapter. Keep production credentials, logs, databases, backups, browser profiles and raw import archives out of Git.
