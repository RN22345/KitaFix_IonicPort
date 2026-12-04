import { Routes } from '@angular/router';

/**
 * Team 4 routes. The app shell mounts them under /tabs (one line in app.routes.ts).
 * The address starts with my-repairs so the Repairs tab stays selected on this page.
 */
export const INSIGHTS_ROUTES: Routes = [
  {
    path: 'my-repairs/review/:repairId',
    loadComponent: () =>
      import('./pages/leave-review/leave-review.page').then((m) => m.LeaveReviewPage),
  },
  { path: 'leave-review/:repairId', redirectTo: 'my-repairs/review/:repairId' }, // old address
];
