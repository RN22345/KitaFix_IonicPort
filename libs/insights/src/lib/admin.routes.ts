import { Routes } from '@angular/router';

/** Team 4's admin screens, shown inside the app's admin tabs (src/app/admin). */
export const INSIGHTS_ADMIN_ROUTES: Routes = [
  { path: 'overview', loadComponent: () => import('./pages/admin/overview/overview.page').then((m) => m.OverviewPage) },
  { path: 'insights', loadComponent: () => import('./pages/admin/insights/insights.page').then((m) => m.InsightsPage) },
];
