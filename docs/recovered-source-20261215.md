# Building the December 15 source

The Next.js app lives in `recovered-source-20261215/frontend`. It uses Next 16.4.6 and React 19.3.1. The [R16 export](windows-source-provenance.md) came from a later release. We haven’t reproduced that export from this source.

## Run the frontend

You’ll need Node.js 22 or later, Python 3.11 or later, the Python package `zstandard` and authorized access to `Yumi-source-20261215.tar.zst`. A fresh clone lacks two teaching files that the app imports directly. The restore script verifies the archive and both files against the [original hashes](../manifests/recovered-source-20261215.json). It also checks and restores two grading fixtures under `contracts/fixtures/` for the test suite. It leaves local edits alone.

From the repository root, substitute the path to your archive and run

```sh
python recovered-source-20261215/restore_inputs.py /path/to/Yumi-source-20261215.tar.zst
cd recovered-source-20261215/frontend
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npm run dev
```

The two local files are `src/features/learn/grammar-guide.ts` and `src/mocks/sample-import.json`. Keep them out of Git until redistribution rights are clear. You’ll also need separate access to the services, private configuration, images and recordings. See [local backend setup](local-backend-build.md).

## What came from the archive

The phone backup was 377,183,890 bytes. Its SHA-256 was `eceb56328175a9f638c01db3c5121799009a3d11d9a009b2498a841bc7a0f4eb`. The original recovery process checked the archive for unsafe paths and links, then verified the selected files by hash.

The first import included 542 of 547 selected files (3,353,071 bytes). It covered the frontend, five frontend build files and the Java sources and POMs for Content, Progress and Session. Two tests contained possible credentials and stayed out of Git. The remaining three files were the two teaching files above and `samples.ts`, which was restored later.

Commit `88870e2` preserves the frontend before the English copy and code edits. The manifest describes the original import. Use that revision when comparing file hashes. The current Identity source lives in `backend/identity`.

## Java verification on December 29, 2026

Commit `155c202` preserves the Java files used in this comparison. The original hashes refer to the archived files, including their comments and line endings.

We compiled the three services with JDK 25, using `javac --release 21 -parameters -g` and each JAR’s dependencies from `BOOT-INF/lib`. All 131 class files matched the corresponding files in `BOOT-INF/classes` byte for byte. Twelve resource files differed only in line endings. The comparison covered the saved deployment JARs. We didn’t inspect the running processes on the Mac.

| Service | Version | Classes | JAR SHA-256 |
| --- | --- | ---: | --- |
| Content | 0.1.0 | 27 | `d95168ff9da56ae5ecd7e0f2e799a9039c3a61e0ac2669e28a0785b36bd81590` |
| Progress | 0.1.0-SNAPSHOT | 37 | `56e095d51bb9fbf58d02ca8824f39a9b3e6959bc45dca0382b6bb3ef453fda53` |
| Session | 0.1.0-SNAPSHOT | 67 | `5cb3c933447a00b5c7002078cca9af08c7a36efb3f9b120547d1a5fd46a5c334` |

The POMs target Java 21 and Spring Boot 4.1.3 under `dev.bislamalearn`. The December 15 archive also held an older Content JAR (87,924,198 bytes, SHA-256 `72f004fbfc690faae22fa7716bef08c60ffd4dc73dceaeb268acd0427570bbb5`). Some source files were newer than that JAR. The archive had no Progress or Session JAR.

Keep the APiCS source links and CC BY 4.0 credits, along with the Peace Corps dialogue credits. Check permissions separately before sharing other teaching materials or audio.
