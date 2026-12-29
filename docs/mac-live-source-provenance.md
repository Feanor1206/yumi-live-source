# Backend files from the Mac

The [Mac inventory](../manifests/mac-live-source.json) records the size, origin and SHA-256 of each file. All 24 files matched the installed release when the snapshot was taken.

Use commit `155c202` to check the original file hashes. Later revisions edit comments in Learner and rename local variables and functions in the adapter. The inventory still describes the installed files.

## Learner

The 20 files under `backend/learner/` include the Python service, schema, Alembic revision 0001, project settings and dependency lockfile. The installed release used five tables. The proposed migration for separate learning directions hadn’t shipped.

## Origin adapter

The four Node.js modules in `backend/edge-adapter/` route requests to local services and prevent duplicate session starts. The [Cloudflare Workers](windows-source-provenance.md) run separately.

## Java services

The Mac held compiled JARs for Identity, Content, Progress and Session. The inventory records their fingerprints. The [Windows snapshot](windows-source-provenance.md) supplied the Identity source. The [December 15 archive](recovered-source-20261215.md) supplied the other three services.

## What stays private

The snapshot excludes databases, recordings, learner records, the session ledger, environment files, credentials, certificates, tunnel settings, LaunchAgents and logs. It also excludes Android, build outputs and third-party dependency directories.

The handoff didn’t establish a project license. Third-party components retain their own licenses. The API had a transport outage at the time of the handoff. File hashes can confirm which code was installed, but they can’t tell you whether the service is reachable today.
