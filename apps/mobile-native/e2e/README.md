# Mobile E2E (Maestro on the iOS simulator)

The flows drive the real app against GreenMail from `docker-compose.test.yml`. Only the `e2e` app variant (bundle id `sk.relay.mobile.e2e`) trusts the GreenMail and STARTTLS test certificates, pinned per port and only for loopback hosts. The production variant (`sk.relay.mobile`) contains no test trust.

## Prerequisites

- Xcode with an iOS simulator, CocoaPods, Node 24 and pnpm.
- A JDK 17 or newer for Maestro. Pick one:
  - `brew install --cask temurin@21` (needs an admin password), or
  - `brew install openjdk@21` (no admin password), then
    `export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`.
- Maestro CLI 2.12.1: `curl -fsSL "https://get.maestro.mobile.dev" | MAESTRO_VERSION=2.12.1 bash`, then put `~/.maestro/bin` on `PATH`. Check with `maestro --version`.
- GreenMail: `pnpm test:infra:up` from the repo root.
- CocoaPods and prebuild need a UTF-8 locale: `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

## Run the flows

`RELAY_APP_VARIANT=e2e` must be set for prebuild, the native build and Metro, because Metro serves the app config that carries the test trust. Pick the core transport with `EXPO_PUBLIC_RELAY_CORE_RUNTIME` (`worker`, the default, or `in-process`).

```bash
cd apps/mobile-native
export RELAY_APP_VARIANT=e2e EXPO_PUBLIC_RELAY_CORE_RUNTIME=worker
pnpm prebuild
pnpm ios --device "iPhone 17e"
pnpm e2e
```

The app is a development build, so a cleared app opens the dev-client launcher. Every flow therefore opens the bundle through the `exp+relay://expo-development-client` link. `pnpm e2e` passes the Metro URL from `RELAY_E2E_DEV_SERVER` (default `http://localhost:8081`). Set it when Metro runs on another port, or to `none` for a Release build that has the bundle embedded.

Both app variants register the `exp+relay` scheme. Keep only one of them installed on the simulator while the flows run, otherwise the link can open the wrong app (`xcrun simctl uninstall booted sk.relay.mobile`).

`pnpm e2e` refuses to run without `RELAY_APP_VARIANT=e2e`. It creates a fresh GreenMail user through the REST API on port 8086, delivers 3 mails over SMTP 3025, starts the STARTTLS test SMTP server on port 3587 and runs these flows in order, then stops the server and deletes the user:

1. `flows/add-account-starttls.yaml`: IMAPS 3993 with TLS and SMTP 3587 with STARTTLS, the inbox appears, then the app state is cleared.
2. `flows/add-account-and-sync.yaml`: IMAPS 3993 and SMTPS 3465 with TLS, waits for `Vitaj v Relay` and checks the 3 seeded rows, the IDN sender and the dated mail.
3. `flows/restart-persists.yaml`: stops and relaunches the app without clearing state and expects the same rows without a new login.

With more than one booted simulator, pass the target with `RELAY_E2E_DEVICE=<udid>`.

For the other transport, restart Metro with `EXPO_PUBLIC_RELAY_CORE_RUNTIME=in-process` (for example `pnpm start --clear`), relaunch the app and run `pnpm e2e` again.

## Production variant rejects the test certificate

Stop the e2e Metro server first (Ctrl+C in its terminal, or `lsof -ti tcp:8081 | xargs kill`), so `pnpm ios` does not reuse a server that still serves the e2e config. The app also ignores the e2e trust unless its native bundle identifier is `sk.relay.mobile.e2e`.

```bash
cd apps/mobile-native
unset RELAY_APP_VARIANT
xcrun simctl uninstall booted sk.relay.mobile.e2e
pnpm prebuild
pnpm ios --device "iPhone 17e"
maestro test -e EMAIL=relay@relay.test -e PASSWORD=relay-secret \
  -e DEV_SERVER=http://localhost:8081 e2e/production-flows
```

The flow fills IMAPS 3993 and SMTPS 3465 with TLS on `localhost`, scrolls to the connection problems and expects `Certifikát servera nie je dôveryhodný.` while the form stays open. Use `-e DEV_SERVER=none` for a Release build.
