# Performance

What the template does for the mobile app's performance (`apps/mobile`), how it is measured, and
the rules for new code. The first rule: measure before optimizing. Most "optimizations" without a measurement add complexity and fix
nothing; the ones below are either free (configuration) or address a known cost.

- [Targets](#targets)
- [What is already in place](#what-is-already-in-place)
- [Lists](#lists)
- [Rendering](#rendering)
- [Images](#images)
- [Startup](#startup)
- [Bundle budget](#bundle-budget)
- [Network and data](#network-and-data)
- [Measuring](#measuring)
- [Known costs](#known-costs)

## Targets

Set per project; these are reasonable defaults for a commercial app, measured on a **mid-range
Android device in a release build** (an emulator or a debug build says little about real
performance):

| Metric                                 | Target                                  |
| -------------------------------------- | --------------------------------------- |
| Cold start to first interactive screen | < 2 s                                   |
| Interactions (tap → visible response)  | < 100 ms                                |
| Scrolling                              | 60 fps without blank areas              |
| JavaScript bundle (Hermes bytecode)    | within `apps/mobile/bundle-budget.json` |
| Crash-free sessions (Sentry)           | > 99.5 %                                |

## What is already in place

| Measure                                                        | Where                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------- |
| New Architecture (Fabric, TurboModules, bridgeless) and Hermes | Expo SDK 58 defaults; nothing to enable                    |
| React Compiler: components and hooks memoized automatically    | `experiments.reactCompiler` in `apps/mobile/app.config.ts` |
| Virtualized, paginated lists                                   | `PagedList.tsx` (the admin screens)                        |
| Cached, deduplicated server data; no refetch on every focus    | TanStack Query defaults (`queryClient.ts`)                 |
| Images decoded natively, cached, downsampled                   | `Image` (`expo-image`) in `apps/mobile/src/ui`             |
| Styles created once per theme, not per render                  | `createStyles` (`ThemeProvider.tsx`)                       |
| Store selectors: components re-render only on what they read   | Zustand selectors                                          |
| Startup state read synchronously (no flash of defaults)        | `persistentStorageSync`                                    |
| R8 minification and resource shrinking on Android release      | `expo-build-properties` in `apps/mobile/app.config.ts`     |
| Bundle size budget in CI                                       | `pnpm perf:check`                                          |

## Lists

Any list that can grow beyond a screenful is virtualized: `FlatList` (or `SectionList`), never
`ScrollView` with `.map()`. `apps/mobile/src/features/admin/PagedList.tsx` is the reference:

- a stable `keyExtractor` (the id, never the index);
- rows are components that receive only what they render (`UserRow`), so the React Compiler can
  skip unchanged rows;
- pagination with `onEndReached` and `onEndReachedThreshold`, guarded against duplicate requests
  (`hasNextPage && !isFetchingNextPage`);
- pull to refresh, empty and error states, a footer spinner while the next page loads; a refresh
  or a next page that fails keeps the rows on screen and says so where it happened (above the
  list, at its end), with a retry;
- `removeClippedSubviews` on Android.

Add when a measurement shows the need:

- fixed-height rows: `getItemLayout` (no measuring pass, instant `scrollToIndex`);
- heavy rows or thousands of items: [FlashList](https://shopify.github.io/flash-list/) (view
  recycling); remember `recyclingKey` on images in recycled rows;
- `initialNumToRender`, `windowSize`, `maxToRenderPerBatch` tuning, measured.

## Rendering

- The React Compiler memoizes components and hooks; manual `useMemo`, `useCallback` and `memo` are
  not needed for render performance and add noise. Code must follow the Rules of React for the
  compiler to apply (the React Compiler rules of `eslint-plugin-react-hooks`, which
  `eslint-config-expo` enables, report violations).
- Keep state as local as possible: a text field's value lives in the screen, not in a store, so
  typing re-renders one screen and not the app.
- Select from stores (`usePreferences((state) => state.theme)`), never the whole store.
- Animations: `react-native-reanimated` runs them on the UI thread (it ships with Expo Router;
  declare it with `pnpm --filter mobile exec expo install react-native-reanimated` before importing
  it); never animate with `setState` in a loop or JavaScript timers.
- Heavy work (parsing a large payload, sorting thousands of rows) does not run during a render or
  a gesture: do it in the query function (once per fetch), or defer it with
  `InteractionManager.runAfterInteractions` / `requestIdleCallback`.

## Images

`Image` from `apps/mobile/src/ui` (built on `expo-image`): native decoding off the JavaScript
thread, memory and disk cache, downsampling to the displayed size, placeholders (blurhash/thumbhash)
and a short transition. Rules:

- ask the server for an image close to the displayed size (a CDN size parameter); a 4000 px photo in
  a 64 dp thumbnail wastes bandwidth and memory even when downsampled;
- give lists' images a `recyclingKey`;
- bundled images: PNG/WebP at the sizes used, compressed; they count toward the assets budget and
  every OTA update that changes them downloads them again.

## Startup

What happens before the first screen, in order: native launch → Hermes loads the bundle (bytecode:
no parsing) → module scope of `apps/mobile/src/app/_layout.tsx` (observability, notifications, query
client) → first render, under the splash screen → session restore (secure storage read) → splash
screen hidden.

- Keep module scope cheap: no network calls, no large JSON parsing, no synchronous storage reads
  beyond the few startup keys.
- The splash screen stays until the session is restored, so the first visible screen is the right
  one; a restore never waits for the network (offline launches are instant).
- Import heavy, rarely used modules where they are used, not in the root layout.
- Fonts: the template uses system fonts. Custom fonts are embedded at build time with the
  `expo-font` config plugin (no runtime loading, no flash), not loaded with `useFonts` at startup.

## Bundle budget

`pnpm build` (every package; `pnpm --filter mobile build` for the app alone) exports the release
JavaScript bundles (Hermes bytecode) for Android and iOS into `apps/mobile/dist/`; `pnpm perf:check`
compares them with `apps/mobile/bundle-budget.json` (`apps/mobile/scripts/check-bundle-size.mjs`)
and fails when a bundle or the assets of a platform grow past it. Both run in
`pnpm build && pnpm perf:check`, `pnpm verify` and CI.

Measured with Expo SDK 58:

| Platform | Bundle (Hermes bytecode) | gzip     | Assets | Budget (bundle / assets) |
| -------- | ------------------------ | -------- | ------ | ------------------------ |
| Android  | 5 948 kB                 | 2 559 kB | 419 kB | 6 600 / 500 kB           |
| iOS      | 5 958 kB                 | 2 565 kB | 419 kB | 6 600 / 500 kB           |

From SDK 57 (5 778 and 5 448 kB), the bundles grew mostly with the Sentry SDK the Expo SDK pins
(`@sentry/react-native` 7 to 8: about 515 kB, most of it `@sentry/conventions`) and React Native
itself (about 90 kB). Android's assets lost 943 kB: Expo Router no longer depends on `expo-symbols`
and its icon font, which the app never used.

The bundle matters three times: it is inside every store binary, Hermes maps it at every start, and
an OTA update downloads it (compressed) every time it changes. When the check fails:

1. Find what grew with Expo Atlas: `EXPO_ATLAS=true pnpm --filter mobile build` (the app's own
   script: Turborepo's cache of `pnpm build` does not know `EXPO_ATLAS`), then
   `pnpm dlx expo-atlas apps/mobile/.expo/atlas.jsonl` shows the bundle's modules by size. Expo CLI
   adds `expo-atlas` to the app's development dependencies for that build: leave it out of the
   commit (`git checkout apps/mobile/package.json pnpm-lock.yaml`, then `pnpm install`).
2. Drop or replace the heavy dependency, import only what is used (`lodash/debounce`, not `lodash`),
   compress images.
3. If the growth is justified, raise the budget in the same pull request and say why. A reviewer of
   `apps/mobile/bundle-budget.json` (CODEOWNERS) decides.

## Network and data

- TanStack Query deduplicates identical requests, caches results (30 s fresh) and cancels the
  requests of screens the user left.
- Paginate on the server (`limit`/`offset` or cursors); never download a whole collection to filter
  it on the device.
- Debounce search input (`useDebouncedValue`, 300 ms): one request per pause in typing.
- Prefetch the next screen's data when the intent is clear (`queryClient.prefetchQuery` on press-in
  of a row), not speculatively for everything.

## Measuring

| Question                               | Tool                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| Which component re-renders and why     | React DevTools Profiler (`j` in the `pnpm start` terminal opens the DevTools)        |
| JavaScript CPU time                    | React Native DevTools, Performance panel (`j` in the `pnpm start` terminal)          |
| Frame drops, UI vs JavaScript thread   | Performance monitor (dev menu); Android Studio profiler; Xcode Instruments           |
| Startup and slow screens in production | Sentry performance tracing (`EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, a small sample) |
| What is in the bundle                  | Expo Atlas (above)                                                                   |
| Release behavior on a device           | a `preview` build, or `pnpm android --variant release` locally                       |

Always measure release builds: development builds run without minification, with extra checks and
the dev tools attached, and are several times slower.

## Known costs

Framework costs measured in the template, not worth fighting:

- **Expo Router's optional peers** (`react-native-reanimated`, `react-native-worklets`,
  `react-native-gesture-handler`): pnpm installs them with Expo Router, and autolinking compiles
  their native code into every build, used or not.
- **`expo-dev-client`** is a dependency so development builds have the launcher and dev menu. Its
  tools exist only in debug builds; a release build changes by little more than a few header files.
