# Changelog

## [0.8.1](https://github.com/notz/vizcite/compare/v0.8.0...v0.8.1) (2026-12-31)


### Documentation

* **website:** address self-hosters instead of developers on the home page ([#73](https://github.com/notz/vizcite/issues/73)) ([0bf3ab0](https://github.com/notz/vizcite/commit/0bf3ab062b85a2c106c3e5af07d4b1c835c11bbf))

## [0.8.0](https://github.com/notz/vizcite/compare/v0.7.0...v0.8.0) (2026-12-31)


### Features

* add generative AI scope to Search Console performance ([#69](https://github.com/notz/vizcite/issues/69)) ([ad8d413](https://github.com/notz/vizcite/commit/ad8d4137fb9145d6fbc4b646893467fce0997147))


### Bug Fixes

* **auth:** give identical login answers for unknown accounts ([#70](https://github.com/notz/vizcite/issues/70)) ([f9b5688](https://github.com/notz/vizcite/commit/f9b56886143899093d35af071f2b6cdd92011a7b))
* **deps:** bump motion from 14.14.0 to 15.0.3 ([#63](https://github.com/notz/vizcite/issues/63)) ([4f75423](https://github.com/notz/vizcite/commit/4f75423d014a093c554da4877275022ff7389a8d))
* **deps:** bump nodemailer from 10.6.7 to 11.4.1 ([#67](https://github.com/notz/vizcite/issues/67)) ([d38211e](https://github.com/notz/vizcite/commit/d38211e835348b71274c1fa9963500462d3135dd))
* **deps:** bump the minor-and-patch group across 1 directory with 21 updates ([#64](https://github.com/notz/vizcite/issues/64)) ([b2e51bb](https://github.com/notz/vizcite/commit/b2e51bb63b48b43ab436d4cec50992cdae73426c))
* **deps:** bump the minor-and-patch group with 6 updates ([#66](https://github.com/notz/vizcite/issues/66)) ([d27ab16](https://github.com/notz/vizcite/commit/d27ab16fe883dc35c8d949ab908305332b619eab))
* **deps:** bump unpdf from 2.2.3 to 3.1.0 ([#62](https://github.com/notz/vizcite/issues/62)) ([eddae1c](https://github.com/notz/vizcite/commit/eddae1caac2d9be993eb81e8aa100024579fd195))
* harden favicon proxy, origin check and CI token ([#71](https://github.com/notz/vizcite/issues/71)) ([1066e94](https://github.com/notz/vizcite/commit/1066e94b95ee5600960ac37f64b38239b1c2e61d))
* **jobs:** keep cancelled jobs cancelled and ignore outdated attempts ([#72](https://github.com/notz/vizcite/issues/72)) ([f87e010](https://github.com/notz/vizcite/commit/f87e010f690ebb4b58c67dc1dd107152b1a2b02e))
* send only startDate and endDate in GA4 dateRanges ([#68](https://github.com/notz/vizcite/issues/68)) ([a0f4e48](https://github.com/notz/vizcite/commit/a0f4e483480740421443e1a11c43e0ad840abe98))

## [0.7.0](https://github.com/notz/vizcite/compare/v0.6.0...v0.7.0) (2026-12-10)


### Features

* **charts:** bucket AI and rank trend charts by check schedule ([#59](https://github.com/notz/vizcite/issues/59)) ([f2f8977](https://github.com/notz/vizcite/commit/f2f8977f7f7ed027e29c0fe3949d91c8925c10fd))

## [0.6.0](https://github.com/notz/vizcite/compare/v0.5.0...v0.6.0) (2026-12-10)


### Features

* **ai-tracking:** throttle local agent and retry failed answers ([#58](https://github.com/notz/vizcite/issues/58)) ([e511f5f](https://github.com/notz/vizcite/commit/e511f5f6122d07fdd6b6cf398b5f944d328bad3c))


### Bug Fixes

* **deps:** bump the minor-and-patch group with 15 updates ([#56](https://github.com/notz/vizcite/issues/56)) ([55d4a44](https://github.com/notz/vizcite/commit/55d4a44405b343fc1d044f2b36d9838fe085506a))

## [0.5.0](https://github.com/notz/vizcite/compare/v0.4.1...v0.5.0) (2026-12-04)


### Features

* **agents:** share a local agent with the whole workspace ([#52](https://github.com/notz/vizcite/issues/52)) ([e466b0f](https://github.com/notz/vizcite/commit/e466b0f76dbfe0c587c43c3c606b603d095dc6de))
* **audit:** choose weekday and start time for scheduled audits ([#54](https://github.com/notz/vizcite/issues/54)) ([2054034](https://github.com/notz/vizcite/commit/20540340febddfacb807fbdb3efd82754da4c8f1))
* **chat:** use skills in the agent chat ([#53](https://github.com/notz/vizcite/issues/53)) ([f0004f0](https://github.com/notz/vizcite/commit/f0004f0ba211300d328ea12761016c686e4b3759))

## [0.4.1](https://github.com/notz/vizcite/compare/v0.4.0...v0.4.1) (2026-11-30)


### Bug Fixes

* **admin:** prune audits, usage events and notifications ([#40](https://github.com/notz/vizcite/issues/40)) ([52e6a2d](https://github.com/notz/vizcite/commit/52e6a2d134c7902bd1c7a522e6598653f120719b))
* **admin:** revoke agent tokens and pause report schedules when a member leaves ([#34](https://github.com/notz/vizcite/issues/34)) ([f5cfad3](https://github.com/notz/vizcite/commit/f5cfad332a1628efa8e18223b216aee037932a99))
* **ai:** record LLM spend per billed response and enforce budget on API engines ([#36](https://github.com/notz/vizcite/issues/36)) ([e9bda9d](https://github.com/notz/vizcite/commit/e9bda9d67a832a91be669c6dd0f7445d9f13803d))
* **ai:** set total_tasks before tracking jobs can finish ([#32](https://github.com/notz/vizcite/issues/32)) ([8115985](https://github.com/notz/vizcite/commit/8115985241f037728a1f844502e4ed7a01eada86))
* **attribution:** keep identical rows when importing survey CSVs ([#35](https://github.com/notz/vizcite/issues/35)) ([398cc58](https://github.com/notz/vizcite/commit/398cc585a9cb7fa57574d250f90dceb9cf13177b))
* **attribution:** stop anonymous snippet conversions from inflating revenue ([#28](https://github.com/notz/vizcite/issues/28)) ([8cf439a](https://github.com/notz/vizcite/commit/8cf439a61c83c3e1c2c0f741bc412beb03e6fe46))
* bound the cost of share views and the in-memory rate limiter ([#31](https://github.com/notz/vizcite/issues/31)) ([5fa591b](https://github.com/notz/vizcite/commit/5fa591b9f27a27c330594f9d61f9459fb75ba6d5))
* **chat:** keep share, schedule and delete tools out of in-app chat ([#27](https://github.com/notz/vizcite/issues/27)) ([b9bb319](https://github.com/notz/vizcite/commit/b9bb319279ba2a0441a7dacd01592c9ed7aef1a5))
* **deps:** bump the minor-and-patch group across 1 directory with 14 updates ([#45](https://github.com/notz/vizcite/issues/45)) ([be03d6d](https://github.com/notz/vizcite/commit/be03d6de65c87e2792e3b0a9fa5350e563dafeb5))
* do not publish the app port on all interfaces and use the proxy-aware client IP ([#37](https://github.com/notz/vizcite/issues/37)) ([4b5639a](https://github.com/notz/vizcite/commit/4b5639a7ee6b035ad9a9169f694c4a5908517159))
* **export:** keep numbers numeric in CSV exports ([#39](https://github.com/notz/vizcite/issues/39)) ([fb522e0](https://github.com/notz/vizcite/commit/fb522e01d8a8a6bcbcf832475a360d8cf207e8da))
* **jobs:** drain and release running jobs on shutdown ([#29](https://github.com/notz/vizcite/issues/29)) ([9240f90](https://github.com/notz/vizcite/commit/9240f90f0dad90985e7894e67601440ac941a6a1))
* **knowledge:** parse DOCX XML in linear time ([#44](https://github.com/notz/vizcite/issues/44)) ([61c23f4](https://github.com/notz/vizcite/commit/61c23f48517ae5fe81aa60824cc40675b4c394b6))
* recover stuck report deliveries and uploads, and retry lost alert deliveries ([#43](https://github.com/notz/vizcite/issues/43)) ([681f6eb](https://github.com/notz/vizcite/commit/681f6ebda8df85b8da0337aeb0162b9b7e0c7455))
* **reports:** compute report KPIs with the tracker's definitions ([#33](https://github.com/notz/vizcite/issues/33)) ([6fd3ba2](https://github.com/notz/vizcite/commit/6fd3ba2f0e99535669098337d173a94d29ef260f))
* **reports:** end rolling periods at the last day with complete data ([#25](https://github.com/notz/vizcite/issues/25)) ([61c9b3a](https://github.com/notz/vizcite/commit/61c9b3a7ef89fde533ea774114a3363841b58d9c))
* **reports:** honour password and disabled state on share links ([#38](https://github.com/notz/vizcite/issues/38)) ([ea56c17](https://github.com/notz/vizcite/commit/ea56c171af6edcc5955d3b22cfa0c88b6150f53e))
* **seo:** re-run a failed rank check when its job is retried by hand ([#48](https://github.com/notz/vizcite/issues/48)) ([bb8d0dc](https://github.com/notz/vizcite/commit/bb8d0dcc1904e69266d088250e476febf6728d77))
* **settings:** never overwrite secrets that failed to decrypt ([#26](https://github.com/notz/vizcite/issues/26)) ([b727eba](https://github.com/notz/vizcite/commit/b727ebae38c111d42d14516146a532bc6eb9b985))
* **website:** serve installer at vizcite.com/install.sh and fix broken links ([cf41fcd](https://github.com/notz/vizcite/commit/cf41fcd04c48764a172fdbac525dd489d5df3a2d))


### Refactoring

* **security:** share one SSRF guard instead of five diverging copies ([#42](https://github.com/notz/vizcite/issues/42)) ([0172a16](https://github.com/notz/vizcite/commit/0172a16e322cfb6e20af344fab95b6ff1939ea8e))


### Documentation

* website and readme integrations ([#22](https://github.com/notz/vizcite/issues/22)) ([ce28ead](https://github.com/notz/vizcite/commit/ce28ead472ceeb053d8273a3f91e2c7b34c9215a))

## [0.4.0](https://github.com/notz/vizcite/compare/v0.3.0...v0.4.0) (2026-11-26)


### Features

* **audit:** Work with Agent button on audit issues ([#20](https://github.com/notz/vizcite/issues/20)) ([d761b3d](https://github.com/notz/vizcite/commit/d761b3ded20cf3c19259129208646f8a20ed93f4))
* **cms:** Kirby site edits with block text per language ([#16](https://github.com/notz/vizcite/issues/16)) ([7320d83](https://github.com/notz/vizcite/commit/7320d83cfc4b2fc3a70953ebeda8129e2fa36e4d))


### Bug Fixes

* **agent:** keep install dialog open after creating the first agent ([#21](https://github.com/notz/vizcite/issues/21)) ([b4aabcc](https://github.com/notz/vizcite/commit/b4aabcc00ba0d52cccd0e7eee0fb26567ed2c711))

## [0.3.0](https://github.com/notz/vizcite/compare/v0.2.0...v0.3.0) (2026-11-25)


### Features

* **agent:** add --id to install several agents per machine ([#17](https://github.com/notz/vizcite/issues/17)) ([75f361f](https://github.com/notz/vizcite/commit/75f361ffd63ed37a869ad69584e390bbeee2f424))

## [0.2.0](https://github.com/notz/vizcite/compare/v0.1.1...v0.2.0) (2026-11-24)


### Features

* **analytics:** never store crawler IPs; filter bots in Vector/Fluent ([#14](https://github.com/notz/vizcite/issues/14)) ([3cab178](https://github.com/notz/vizcite/commit/3cab1787aa1cb600fb403b9af0cae45337832d4c))


### Documentation

* cleanup references ([ad24714](https://github.com/notz/vizcite/commit/ad247149db2334e2993a077040a32531eac9c452))

## [0.1.1](https://github.com/notz/vizcite/compare/v0.1.0...v0.1.1) (2026-11-23)


### Bug Fixes

* update resolve_goto_urls usage ([#12](https://github.com/notz/vizcite/issues/12)) ([e1ac629](https://github.com/notz/vizcite/commit/e1ac629e77b1745f11b76ce5ef1496dd63c0932d))

## 0.1.0 (2026-11-23)


### Features

* initial release of Vizcite ([5f537fc](https://github.com/notz/vizcite/commit/5f537fceb6576371c70cb1051aa4387456208886))
