import { Routes } from '@angular/router';
import { adminOnlyGuard } from './guards/admin-only.guard';

/**
 * Team 3-owned routes, shown inside the technician tabs (/ops) and the admin tabs (/admin).
 * The module root opens the queue: both roles have it.
 * REMOVE-CANDIDATE 5 (docs/Removal_Candidates.md): admin-portal repeats Team 4's
 * Overview and the queue. It has no tab any more; the address still works.
 */
export const REPAIR_OPS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'repair-queue' },
  {
    path: 'admin-portal',
    canActivate: [adminOnlyGuard],
    loadComponent: () =>
      import('./pages/admin-portal/admin-portal.page').then((m) => m.AdminPortalPage),
  },
  {
    path: 'repair-queue',
    loadComponent: () =>
      import('./pages/repair-queue/repair-queue.page').then((m) => m.RepairQueuePage),
  },
  {
    path: 'service-catalog',
    canActivate: [adminOnlyGuard],
    loadComponent: () =>
      import('./pages/service-catalog/service-catalog.page').then((m) => m.ServiceCatalogPage),
  },
];
