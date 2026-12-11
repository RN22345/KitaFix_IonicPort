# Removal candidates

These parts of the app look finished but are not connected to anything that works. They are **marked, not removed**. The group decides for each one: connect it, or delete it.

To find the code, search for `REMOVE-CANDIDATE` and the number.

| # | What the user sees | Why it is on the list | Where the code is | To keep it, build this |
|---|---|---|---|---|
| 1 | ~~Home: **Special offers**~~ | **Removed 2026-12-11.** | - | - |
| 2 | Home: **Your customer rank** | **Kept as a badge, 2026-12-11.** It still gives nothing; the card says nothing that promises a perk (label "Your progress"). | `libs/booking/.../models/rank.model.ts`, rank section of `dashboard.page.html` | A benefit for each rank, if the shop ever wants one |
| 3 | ~~Top bar: **Your location**~~ | **Replaced 2026-12-11** by "Your branch": the booking form starts with it. | `services/branch-preference.service.ts`, `ui/top-nav` | Real branch positions in `environment.ts` (`branchPoints`) |
| 4 | ~~Repairs: **Favourites**~~ | **Removed 2026-12-11.** | - | - |
| 5 | Nothing: no tab or button opens it. Only the address `/admin/admin-portal` does. | Team 3's **Admin Portal** shows the same counts as Team 4's Overview and the same repairs as the queue. | `libs/repair-ops/.../pages/admin-portal/`, one route in `repair-ops.routes.ts` | No need. Overview and the queue cover it. |
| 6 | Accounts: permissions such as **Register devices** and **Manage technicians** | The list is text only. Those two have no screen. The technician text says "updates status", but only an admin can change a status. The real rules are in the database. | `libs/accounts/.../services/accounts.ts` (`roles`), `ALL_PERMISSIONS` in `libs/accounts/.../models/account.model.ts` | Change the text to match what each role can do |

## Files that nothing uses

They are copied into every build (about 960 kB in total). Nothing in the code refers to them.

- `src/assets/kitafix_icon.png`
- `src/assets/kitafix_icon.webp`
- `src/assets/logo-text.png`
- `src/assets/moodboard.jpg`
- `src/assets/icons/service-battery.png`, `service-repair.png`, `service-screen.png`, `service-water.png`

## Not a removal, but the shop must decide

- **Camera and Speaker / mic have no service.** The booking form offers both problems, but the service list has nothing for them. Such a booking needs a service row, so it is saved with a stand-in service, and the customer sees "Quoted at the shop". Add a "Diagnosis" service, or one service for each problem, on the admin Services tab.
