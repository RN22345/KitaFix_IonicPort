# Removal candidates

These parts of the app look finished but are not connected to anything that works. They are **marked, not removed**. The group decides for each one: connect it, or delete it.

To find the code, search for `REMOVE-CANDIDATE` and the number.

| # | What the user sees | Why it is on the list | Where the code is | To keep it, build this |
|---|---|---|---|---|
| 1 | Home: **Special offers** (15% off, free diagnostic, payday deal) with codes | The offers are typed into the page. The booking form has no place for a code, and no price uses one. The button copies the code and opens the booking form at the normal price. | `libs/booking/.../dashboard/dashboard.page.ts` (`Offer`, `offers`, `scrollOffers`, `goToOffer`, `onOfferScroll`, `useOffer`), section 3 of `dashboard.page.html`, `.offer*` in the scss | An `offers` table, an admin screen to edit it, a code box in the booking form, and a discount that the database checks |
| 2 | Home: **Your customer rank** (New, Established, Elite) | It counts completed repairs, but gives the customer nothing. No price, booking limit or staff screen reads it. | `libs/booking/.../models/rank.model.ts`, section 4 of `dashboard.page.html`, `.rank*` in the scss | A benefit for each rank, shown to the customer and applied by the shop |
| 3 | Top bar: **Your location** | The text stays in this browser. Booking asks for a branch and never reads it. "Use my current location" only writes the coordinates. | `libs/booking/.../ui/top-nav/top-nav.component.ts` (`LOCATION_KEY`, `saveLocation`, `detectLocation`, the location popover) | "Nearest branch first" in the booking form, which needs coordinates for each branch |
| 4 | Repairs: **Favourites** (heart, tab and counter) | The list stays in this browser. It is gone on another device or after the browser data is cleared. | `libs/booking/.../services/repair-extras.service.ts`, heart in `repair-card` and `repair-detail`, the `favorites` filter in `my-repairs` | A `repair_favorites` table with RLS |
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
