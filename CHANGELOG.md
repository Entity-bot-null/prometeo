# Changelog

## [0.3.0](https://github.com/Entity-bot-null/prometeo/compare/v0.2.0...v0.3.0) (2026-12-18)


### Features

* **prometeo:** choose a project's targets in a menu and shape any set ([#22](https://github.com/Entity-bot-null/prometeo/issues/22)) ([1451a4d](https://github.com/Entity-bot-null/prometeo/commit/1451a4d4aa053034b13abce54a0173c408847a68))

## [0.2.0](https://github.com/Entity-bot-null/prometeo/compare/v0.1.0...v0.2.0) (2026-12-14)


### ⚠ BREAKING CHANGES

* **connector:** push "Was it you?" through the product's outbox, wire the Expo app on add
* **mobile:** drop the items example, add a home screen, use the app's own session routes
* **api:** one API for browser and mobile sessions, identity only

### Features

* **api:** one API for browser and mobile sessions, identity only ([dcc99b8](https://github.com/Entity-bot-null/prometeo/commit/dcc99b8cb9a1e314f7d5faaedbd0cbb46a5cab0f))
* **api:** report sign-ins and sign-outs through an auth events port ([692ba15](https://github.com/Entity-bot-null/prometeo/commit/692ba15af15bb93711533bba4e7ae8d262402d56))
* **audit-api:** run Audit Hub's API alongside the product API ([779a08a](https://github.com/Entity-bot-null/prometeo/commit/779a08a832af4ee5ac4436d3ffed8ed5ef4d327d))
* **audit-panel:** serve the panel on its own port, against Audit Hub's contract ([5e97946](https://github.com/Entity-bot-null/prometeo/commit/5e9794642738d59a3237a6a27af0031fc6cf1fa7))
* **connector:** check the connectors against the product apps ([898e86a](https://github.com/Entity-bot-null/prometeo/commit/898e86acbe06ff63f76bfd27f55c7c0776c80e65))
* **connector:** connect a product API with or without push notifications ([539eeb4](https://github.com/Entity-bot-null/prometeo/commit/539eeb4b1129cbb7d97ade4151c48816e5d2bd2c))
* **connector:** install into projects created from Prometeo ([02bc158](https://github.com/Entity-bot-null/prometeo/commit/02bc158b50d2aad0404c76cb0721285db4fc7a8d))
* **connector:** push "Was it you?" through the product's outbox, wire the Expo app on add ([4ba718d](https://github.com/Entity-bot-null/prometeo/commit/4ba718d56f03f8c4f6c08592621d2ce695431c8b))
* **connector:** wire the API connector into a Prometeo project on add ([a0c92a7](https://github.com/Entity-bot-null/prometeo/commit/a0c92a79364236a0d19c9a26e848b2d40e159277))
* **connector:** wire the web connector into a Prometeo web app on add ([aa091b5](https://github.com/Entity-bot-null/prometeo/commit/aa091b5d11784888d8b260888393bd4b979212a5))
* **deploy:** a server deployment of Audit Hub's own, and Terraform for either server ([9a2054c](https://github.com/Entity-bot-null/prometeo/commit/9a2054c185f96e3695608deeb4ac5ab85ae852cf))
* **e2e:** build what the selected suites serve before running them ([d2abf4d](https://github.com/Entity-bot-null/prometeo/commit/d2abf4dfb646840234120bac61fcc41ea028e76f))
* **landing:** offer the clients the profile keeps, the web app and the stores ([b311041](https://github.com/Entity-bot-null/prometeo/commit/b31104103f6b8dfbf29a529128acd212694192f3))
* **landing:** show the app's home screen, and say how each client deletes an account ([8de2222](https://github.com/Entity-bot-null/prometeo/commit/8de2222b53bcb9400a65bd02fe1b906f0fb85c15))
* **mobile:** drop the items example, add a home screen, use the app's own session routes ([2e46e37](https://github.com/Entity-bot-null/prometeo/commit/2e46e3751c76d38dfd661f901df14e286be18dcf))
* **observability:** dashboards, SLOs and alert rules of both APIs and the web vitals ([95c65ad](https://github.com/Entity-bot-null/prometeo/commit/95c65ad07fb291cac510734bdf4a08f0fca429e4))
* **observability:** give the mobile app's signals a set of their own ([f5df533](https://github.com/Entity-bot-null/prometeo/commit/f5df533372cb86daa64a5a5b43519c54cc5dbef0))
* **prometeo:** add the CLI that shapes a project to its profile ([601c3ef](https://github.com/Entity-bot-null/prometeo/commit/601c3efd99de0427aefb275ddfd9b1dad447ccf2))
* **prometeo:** drop the template guide and template-only blocks on init ([cafb20c](https://github.com/Entity-bot-null/prometeo/commit/cafb20c5faed4650d7255114d79e405f5b78c9b5))
* **prometeo:** embed Audit Hub in a web, mobile or multiplatform product ([c5c8e5a](https://github.com/Entity-bot-null/prometeo/commit/c5c8e5ad51730303a77ca03ffeb228a940bcfb3a))
* **prometeo:** keep an embedded Audit Hub's connectors of its product's clients only ([32ddd89](https://github.com/Entity-bot-null/prometeo/commit/32ddd892107f2b175eec579fc5560cd5aafe3683))
* **prometeo:** leave the server side out of a portfolio-only project ([91135ea](https://github.com/Entity-bot-null/prometeo/commit/91135ea404b9de033492acbd95378190b65bffa6))
* **prometeo:** make the portfolio site a standalone target ([0aeb506](https://github.com/Entity-bot-null/prometeo/commit/0aeb506f2189268947e09cf6e69345d3816034d5))
* **prometeo:** own a path by a set of targets that must all stay ([8cf61fe](https://github.com/Entity-bot-null/prometeo/commit/8cf61fea5fcf74f6d418e90055fbf1f9492674ee))
* **prometeo:** own the web image, deployments and signals of each target ([afa48c6](https://github.com/Entity-bot-null/prometeo/commit/afa48c6e7f4ebb7d02144ca34c35417b097ea4e8))
* **prometeo:** preview a profile's leftovers without shaping the project ([7ec63ff](https://github.com/Entity-bot-null/prometeo/commit/7ec63ff84b9a335866c9021a9be8c3a1b907bf5e))
* **prometeo:** refuse a landing with neither the web app nor the mobile app ([4f18dc0](https://github.com/Entity-bot-null/prometeo/commit/4f18dc091bfa4f794c817526b0632c3cff1f0e90))
* **prometeo:** regenerate the contracts after init's install ([04b0f26](https://github.com/Entity-bot-null/prometeo/commit/04b0f268f398d3aa08da31cc5d2116ab80b83504))
* **prometeo:** report docs that name a file of a dropped target ([802179c](https://github.com/Entity-bot-null/prometeo/commit/802179ccbf5b795a24fc8860838a012d49d3decc))
* **scripts:** profile-aware dev, contract, db and repository gates ([bc01747](https://github.com/Entity-bot-null/prometeo/commit/bc017474d075e1aecea305fdecf6e1d1eeeb087d))
* **site:** add a static portfolio site in Astro ([9b3588f](https://github.com/Entity-bot-null/prometeo/commit/9b3588fba044c6edf78ff47c6dd711c18136e6fe))
* **web:** delete the account from the account page ([5f4e58e](https://github.com/Entity-bot-null/prometeo/commit/5f4e58e27b35249feacd0eae1138962170374679))
* **web:** run the web app and its browser suite against the unified API ([e42ff9a](https://github.com/Entity-bot-null/prometeo/commit/e42ff9afec19f76eaa57fac18db68d2e12d0247d))


### Bug fixes

* **api:** close each connection as soon as it is idle while draining ([e9ccfa9](https://github.com/Entity-bot-null/prometeo/commit/e9ccfa955ce0742bb39107591a988d6d0149f6c8))
* **audit-api:** close the delete functions again after a restore, and say when they are open ([81f4197](https://github.com/Entity-bot-null/prometeo/commit/81f4197faf67450ce5ef07bc2e20f4bd04294889))
* **audit-api:** keep the migration history to its owner ([49a18d2](https://github.com/Entity-bot-null/prometeo/commit/49a18d22f1203d29e628647316cd113472cc3702))
* **audit:** accept precise device locations at ingestion ([#21](https://github.com/Entity-bot-null/prometeo/issues/21)) ([761b474](https://github.com/Entity-bot-null/prometeo/commit/761b4749914bb5b6798001e195ccf643cdfbe701))
* **audit:** name Audit Hub's own commands, and the product apps through the registry ([652005d](https://github.com/Entity-bot-null/prometeo/commit/652005d09e4a588a9cb459ef6643e8cd1ca122d1))
* **audit:** name refinement errors with zod 4's error option ([92e1816](https://github.com/Entity-bot-null/prometeo/commit/92e18161b2cadeb55e07704c4140454da3812c4e))
* **ci:** check the docs' links in every shaped profile ([60ebeda](https://github.com/Entity-bot-null/prometeo/commit/60ebeda5cf2a1f150787a9bf663b9e2b06c38999))
* clear the findings of the per-package lint in the API and the mobile app ([cbc7263](https://github.com/Entity-bot-null/prometeo/commit/cbc72635f749a3b7e105f217c17cb46a673c8a17))
* close the open code scanning and Dependabot alerts ([#18](https://github.com/Entity-bot-null/prometeo/issues/18)) ([3de493d](https://github.com/Entity-bot-null/prometeo/commit/3de493df5905addd433301ed9805ff962ea1c657))
* **connector:** add the push tokens' check only where the table still is ([012a77f](https://github.com/Entity-bot-null/prometeo/commit/012a77f5bb86ec745ba5e7fa1f6dc00d13203243))
* **connector:** end the session the way the product API does in the API's spec ([04fcc04](https://github.com/Entity-bot-null/prometeo/commit/04fcc0421c7201f48acadfe2590a68b4281bbdb0))
* **connector:** fit the API and web connectors to the unified product API ([58f410a](https://github.com/Entity-bot-null/prometeo/commit/58f410a26af5901a219035a89545a36d8630ccb1))
* **contract:** export each API's contract in the environment its drift spec uses ([781b503](https://github.com/Entity-bot-null/prometeo/commit/781b5037ec40671a244ec3643518bd8c043229e5))
* **deploy:** let Audit Hub's Redis user reach the audit: keys its API writes ([234f7b0](https://github.com/Entity-bot-null/prometeo/commit/234f7b034b7d5a65b90d85b753d8a3ba04a715b1))
* **deploy:** publish the site only from a commit on main that passed the gates ([5d0c478](https://github.com/Entity-bot-null/prometeo/commit/5d0c4784c2097dfed7d7fdaf92172a1dd38c0006))
* **deps:** force cross-spawn, minimatch and ws past their published advisories ([3bcc68f](https://github.com/Entity-bot-null/prometeo/commit/3bcc68f2671d22cd5f771e27887ceb4da6aaffef))
* **deps:** take node-forge 1.4.4 and terser 5.51.4 for their advisories ([6d38e22](https://github.com/Entity-bot-null/prometeo/commit/6d38e22c95da63cf087266d0c667d0d88854a9f7))
* mark the target-specific parts of the root, infra and tooling files ([adcb6f6](https://github.com/Entity-bot-null/prometeo/commit/adcb6f6da9e41ff1737e0d03910dad848e5fae60))
* **mobile:** run the Android end-to-end flows to the end ([#11](https://github.com/Entity-bot-null/prometeo/issues/11)) ([dbaec44](https://github.com/Entity-bot-null/prometeo/commit/dbaec444ac0c470d53bd87d9ca9f7ee1f94b04e3))
* point the stale ports at the API's 3070 and Mailpit's 8070 ([35052ed](https://github.com/Entity-bot-null/prometeo/commit/35052edeb1c1758d0151e4013b069ef1b37bf3b4))
* **prometeo:** align the profile list to its longest name ([a4bef42](https://github.com/Entity-bot-null/prometeo/commit/a4bef4261d55c2a24e40c60dde26faac5f9a2d16))
* **prometeo:** copy the binary files too when checking a profile ([d0062b8](https://github.com/Entity-bot-null/prometeo/commit/d0062b80519be25f53634850fb96d86a9f97a798))
* **scripts:** align the profiles' summary to its longest name ([7bc5b4a](https://github.com/Entity-bot-null/prometeo/commit/7bc5b4a00bee3aa38c974eb2242e3c82fa2bd49f))
* **scripts:** drop check-iac's helpers with the APIs that use them ([50ca110](https://github.com/Entity-bot-null/prometeo/commit/50ca11063cd02c0c1d0e00edd8a8f48a5316c1d9))
* **scripts:** install the checks' copies on disk, not in the temporary folder ([fbefe13](https://github.com/Entity-bot-null/prometeo/commit/fbefe136e5f88c834d2f112e2ae95b655e7e4dba))
* **scripts:** verify runs expo-doctor only where the mobile app is kept ([fa8c0df](https://github.com/Entity-bot-null/prometeo/commit/fa8c0df0846b20c42d3e16020d7f1ee0685341ab))
* **site:** generate Astro's types before lint and type checks ([a1dcb57](https://github.com/Entity-bot-null/prometeo/commit/a1dcb578d1c6a3388adeaab28b0f87969d4a1931))
* **tooling:** follow main's layout and keep profiles clean ([9feed80](https://github.com/Entity-bot-null/prometeo/commit/9feed805b9ca9ed216590ffc8918819307cfc051))
* **vscode:** the mobile app's search exclusions in its target markers ([ffaa966](https://github.com/Entity-bot-null/prometeo/commit/ffaa966c01b0efbb9cdde07cdf05ef1fffef20fd))

## [1.0.0](https://github.com/Entity-bot-null/project-template-app/compare/v0.2.0...v1.0.0) (2026-10-24)


### Features

* **api:** add the NestJS API ported from project-template-web ([#41](https://github.com/Entity-bot-null/project-template-app/issues/41)) ([0d0122e](https://github.com/Entity-bot-null/project-template-app/commit/0d0122e5e7b4bcfab688a6346102549c6b50a0bc))
* **deploy:** deploy the API and the landing to a server ([#49](https://github.com/Entity-bot-null/project-template-app/issues/49)) ([4bded6a](https://github.com/Entity-bot-null/project-template-app/commit/4bded6a3d7bfc6e7f4f0cd9ef16602142947442f))
* **doberman:** audit in rounds that fix what each one finds (--loop) ([#56](https://github.com/Entity-bot-null/project-template-app/issues/56)) ([83a7c34](https://github.com/Entity-bot-null/project-template-app/commit/83a7c34ac75dd3b19ad599e26d6cb5c380088544))
* **landing:** add the Astro landing and the public web image ([#46](https://github.com/Entity-bot-null/project-template-app/issues/46)) ([4ff09bb](https://github.com/Entity-bot-null/project-template-app/commit/4ff09bb14df45e14a0f95025a2df334bf1495e11))
* **mobile:** use the real API: accounts, email links, admin and minimum version ([#45](https://github.com/Entity-bot-null/project-template-app/issues/45)) ([bf57b2b](https://github.com/Entity-bot-null/project-template-app/commit/bf57b2b502df725cabc1299feafe8605c77db2f1))
* **push:** push notifications through an outbox and Expo's push service ([#55](https://github.com/Entity-bot-null/project-template-app/issues/55)) ([3eb1570](https://github.com/Entity-bot-null/project-template-app/commit/3eb1570cf1721eceae4c18c19c311d26ae81fc1d))


### Bug fixes

* **deps:** install the fixes of the advisories published on 2026-10-23 ([#52](https://github.com/Entity-bot-null/project-template-app/issues/52)) ([f059106](https://github.com/Entity-bot-null/project-template-app/commit/f05910669413effc6c9f5f1ea55e29380667ebb9))
* **mobile:** sign this phone out at once when a link ends every session ([#53](https://github.com/Entity-bot-null/project-template-app/issues/53)) ([1d32487](https://github.com/Entity-bot-null/project-template-app/commit/1d3248724d2a70ed9babadbdfe1b28e2dcba5fc1))
* port the session, email change, outbox and gate fixes of the web template's v2.0.0 audit ([#57](https://github.com/Entity-bot-null/project-template-app/issues/57)) ([0ac4798](https://github.com/Entity-bot-null/project-template-app/commit/0ac479808e58545f5fecc35616ce5ba0f027ce22))

## [0.2.0](https://github.com/Entity-bot-null/project-template-app/compare/v0.1.3...v0.2.0) (2026-10-21)


### ⚠ BREAKING CHANGES

* the app lives in apps/mobile. build:check is now build + perf:check, test:e2e is test:e2e:mobile, the app's contract script is api:types (pnpm contract stays at the root); the local .env goes to apps/mobile/.env and eas commands run in apps/mobile. The move changes the app's runtime version (fingerprint): the first release from the workspace is a store build.

### Bug fixes

* **auth:** keep one renewal at a time across a sign-out and a new sign-in ([#27](https://github.com/Entity-bot-null/project-template-app/issues/27)) ([1f2c081](https://github.com/Entity-bot-null/project-template-app/commit/1f2c081e5d096c65a80ba2659e87a1ed4ddc85ce))
* **items:** say when a refresh or the next page fails with items on screen ([#28](https://github.com/Entity-bot-null/project-template-app/issues/28)) ([23e93ae](https://github.com/Entity-bot-null/project-template-app/commit/23e93ae2bcbe5d2ee93f74221688e00b66f397e7))
* **lint:** give Expo's rules the repository's typescript-eslint plugin ([#39](https://github.com/Entity-bot-null/project-template-app/issues/39)) ([85f140f](https://github.com/Entity-bot-null/project-template-app/commit/85f140f193be2ca2dfcf8e8f51e41da33bc2f89e))
* **ui:** keep the offline banner below the status bar ([#37](https://github.com/Entity-bot-null/project-template-app/issues/37)) ([8938722](https://github.com/Entity-bot-null/project-template-app/commit/89387229c24dc10f2515b75edafcb11091bf3133))


### Refactoring

* move the Expo app to apps/mobile in a pnpm workspace ([#30](https://github.com/Entity-bot-null/project-template-app/issues/30)) ([25f5c7a](https://github.com/Entity-bot-null/project-template-app/commit/25f5c7a9d988886d2bd2f82fb9eb1b68564c46b2))

## [0.1.3](https://github.com/Entity-bot-null/project-template-app/compare/v0.1.2...v0.1.3) (2026-10-20)


### Bug fixes

* **security:** keep Doberman's run directories private ([#24](https://github.com/Entity-bot-null/project-template-app/issues/24)) ([7be057e](https://github.com/Entity-bot-null/project-template-app/commit/7be057e0f823b84c6378554f42787ed35008a74c))

## [0.1.2](https://github.com/Entity-bot-null/project-template-app/compare/v0.1.1...v0.1.2) (2026-10-11)


### Bug fixes

* **navigation:** keep the list below an item opened by a link ([43b49f7](https://github.com/Entity-bot-null/project-template-app/commit/43b49f774505d90d78aacd1366fcd1167f3d06d7))

## [0.1.1](https://github.com/Entity-bot-null/project-template-app/compare/v0.1.0...v0.1.1) (2026-10-11)


### Bug fixes

* **a11y:** read field errors, announce search results, and measure contrast as rendered ([#3](https://github.com/Entity-bot-null/project-template-app/issues/3)) ([24c3079](https://github.com/Entity-bot-null/project-template-app/commit/24c307993c6c240c448445d9751d03972ad7ae98))
* align app links, EAS update and docs with what the code does ([#3](https://github.com/Entity-bot-null/project-template-app/issues/3)) ([24c3079](https://github.com/Entity-bot-null/project-template-app/commit/24c307993c6c240c448445d9751d03972ad7ae98))
* **ci:** keep Dependabot auto-merge to what the maintainer approved ([47e180b](https://github.com/Entity-bot-null/project-template-app/commit/47e180ba702fce7c75224d3fa79d64b8c787f79d))
* **ci:** let main guard accept a template's first push and report long pushes ([47e180b](https://github.com/Entity-bot-null/project-template-app/commit/47e180ba702fce7c75224d3fa79d64b8c787f79d))
* **ci:** let the EAS update workflow read the app config and publish ([47e180b](https://github.com/Entity-bot-null/project-template-app/commit/47e180ba702fce7c75224d3fa79d64b8c787f79d))
* **ci:** retry a tool image pull that a registry rate-limited ([32c376b](https://github.com/Entity-bot-null/project-template-app/commit/32c376b913334a215d4bdbccb9bdff7867b0680e))
* **config:** fail the typecheck when env.ts misses a variable of the schema ([28fc03e](https://github.com/Entity-bot-null/project-template-app/commit/28fc03eea101f6735ad15c17d5e68abc55ce656e))
* **config:** refuse feature flag overrides in production builds ([28fc03e](https://github.com/Entity-bot-null/project-template-app/commit/28fc03eea101f6735ad15c17d5e68abc55ce656e))
* **deps:** fail deps:check when supply-chain settings are weakened ([#3](https://github.com/Entity-bot-null/project-template-app/issues/3)) ([24c3079](https://github.com/Entity-bot-null/project-template-app/commit/24c307993c6c240c448445d9751d03972ad7ae98))
* **lint:** refuse JavaScript files in src/ ([28fc03e](https://github.com/Entity-bot-null/project-template-app/commit/28fc03eea101f6735ad15c17d5e68abc55ce656e))
* **mock-api:** print the adb reverse command for the port it listens on ([7d519b0](https://github.com/Entity-bot-null/project-template-app/commit/7d519b0b6495cbe937bc466cc5ec44f429786c5e))
* **observability:** scrub performance traces before they leave the device ([018c5e7](https://github.com/Entity-bot-null/project-template-app/commit/018c5e7941122257fd578f152dd01389e81d75f0))
* **security:** read license expressions as SPDX does ([28fc03e](https://github.com/Entity-bot-null/project-template-app/commit/28fc03eea101f6735ad15c17d5e68abc55ce656e))
