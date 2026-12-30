This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npm test                    # the app's rules and links, a few seconds (test/, Node 22.15+); run it after every change
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Build phases and run steps are in `../README.md`. Colours, radii and font sizes come from `src/theme/tokens.js` via `useTheme()` — never hardcode them in a screen. Rules (sums, words, states) belong in `src/lib`, without JSX, where `npm test` can reach them.

## Navigation & Routing

- Use **Expo Router** for all navigation. This project is JavaScript (no TypeScript). Routes live in `app/` — every file there is a screen, `_layout.js` files define navigators. Keep non-route code (components, stores, lib, theme) in `src/`.
- Import `Stack`, `Redirect`, `Link`, `router` and `useLocalSearchParams` from `expo-router`; import `Tabs` from `expo-router/js-tabs`.
- The router keeps hidden pages loaded. Every navigator with pages has `screenLayout={whileShown}` (`src/lib/shown.js`), so live data rests in them. An effect that must run at any time (a sound, a badge, a message) goes into the `_layout.js`, not into a page. `Tabs` also take `backBehavior={backBehavior}` (`src/lib/tabBar.js`), or the browser's Back skips pages and can leave the app.
- On the demo the app and the server share one address, so a page and a call can have the same name (`/overview`). Never open an address of the server in the browser: it would open the app. Files are saved with `saveServerFile` (`src/lib/files.js`).
- Route groups do not add a URL segment, so two groups must not contain the same file path (e.g. `(waiter)/order/[id].js` and `(chef)/order/[id].js` would clash).
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
