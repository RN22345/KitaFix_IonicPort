# UI unification plan

**Status, 4 Dec (branch `fix/app-wide-cleanup`).** The basis is Team 2's front end blended with Team 1's blue and green brand style. Steps 1, 2, 3 and 5 below are done. Step 4 is partly done.

| Team | Styling now | Dark and light |
|---|---|---|
| 2 Booking | `--kf-*` tokens in `src/global.scss`, `ThemeService` in `libs/theme` | yes |
| 1 Accounts | one `accounts.scss`, loaded once from `src/global.scss`, on the tokens | yes |
| 3 Repair Ops | one `repair-ops.shared.scss` for the three pages, on the tokens | yes |
| 4 Insights | `admin.shared.scss` and the review page, on the tokens | yes |

If the artists deliver another palette, type or radius, change the tokens in `src/global.scss`. All four teams follow.

## One source of truth: `--kf-*` tokens

Team 2's tokens are already the shared contract (`libs/theme/README.md`). When the artists deliver, put their palette, type and radius into the `:root` / dark blocks of `src/global.scss`, and make every team read only from those.

The steps as they were planned:

1. (done) **Bridge Team 1's SCSS vars to tokens.** At the top of `accounts.scss`, change for example `$blue: #0B5ED7` to `$blue: var(--kf-accent)`, and the same for green, ink, muted, border, danger and the role colours. Wherever the file uses `rgba($x, a)` or `color-mix`, switch to `color-mix(in srgb, $x a%, transparent)` or the `-soft` tokens, because Sass cannot do rgba() on a CSS var. After this, Team 1 pages follow dark/light automatically. Review this with Team 1, because their screens will change colour.
2. (done) **Map Ionic vars once.** `src/global.scss` already sets `--ion-color-primary` from the brand blue. Also set `--ion-background-color`, `--ion-text-color`, `--ion-card-background` and `--ion-border-color` from `--kf-*` in both themes. Then Team 4 (and any Ionic component) follows without code changes. Replace Team 4's leftover hex values (`#f5a623` star, `#fff` banner text) with `--kf-warn` and `--kf-on-hero`. Do the same swap for Team 3's ~37 hex values and the `/ops` tab-bar colours in `src/app/ops/ops-tabs.page.ts`. Most of them are the same brand blue and slate greys that already exist as tokens.
3. (done, in `src/app/admin`) **One admin shell.** Make a single `/admin` shell, owned by Team 1 per the plan, with one tab bar: Overview, Repairs, Services, Insights, Accounts. Roles and Me move under Accounts. Team 3's, Team 4's and Team 1's admin pages become children of it, and `/ops` stays only as the technician shell (Queue, Account). `.acc-tabbar` goes away. Decide Team 3's Admin Portal vs Team 4's Overview first, since they overlap. Do this after the artists draw the admin navigation.
4. (partly done: `kf-page`, `kf-detail`, `kf-field` in `src/global.scss` and the bar buttons in `libs/theme`) **Shared primitives in `libs/theme`.** Move components that more than one team draws into `libs/theme`: card, primary/ghost button, status/role chip, star rating and page header. Each team swaps its local copy when it next touches that screen. Do not do a big-bang rewrite.
5. (solved another way: the file is loaded once instead of once per page) **Split `accounts.scss`.** Keep tokens and mixins in `_accounts-base.scss` and move page-only rules into each page's scss. This fixes the budget warnings.

## Rules for new work

- Use `var(--kf-*)` for colours, shadows, radii and fonts. Do not add new hex values in team code.
- Use the shared names `kf-*` keyframes / `data-tone` (see `libs/theme/README.md`) for status tints.
- Keep layout and structure separate from colour, so a re-skin touches only tokens.
- The Figma draft is guidance, not spec (see CLAUDE.md).

## What to ask the artists for

The fastest hand-off is a token table, not screens:
- light and dark values for each of the `--kf-*` names above
- font, sizes and radius
- one admin navigation layout

Screens can follow afterwards.
