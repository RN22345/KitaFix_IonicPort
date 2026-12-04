import { Routes } from '@angular/router';
import { accountsLoggedInRedirect, accountsRecoveryGuard, accountsRoleGuard } from '@kitafix/accounts';
import { ACCOUNT_ROUTES, adminUsesAdminShell, toOwnShell } from './shell/shell-routes';

/**
 * The app shell only declares lazy routes that point into each team's library
 * (rule R7). Every role has ONE tab shell, and every screen of that role is
 * inside it, so no page ever opens with a second tab bar:
 *   /tabs  - customer:   Team 2 booking, Team 4 my-repairs/review, Team 1 account
 *   /ops   - technician: Team 3 repair queue, Team 1 account
 *   /admin - admin:      Team 4 overview + insights, Team 3 queue + services,
 *                        Team 1 account management + own account
 * Who may open what is Team 1's accountsRoleGuard.
 */
const customerOnly = accountsRoleGuard(['customer']);
const technicianOnly = accountsRoleGuard(['technician']);
const adminOnly = accountsRoleGuard(['admin']);

// shortcut: Team 1 pages are imported by deep path because libs/accounts does
// not export routes yet. Move these into an ACCOUNTS_ROUTES export (rule R6).

export const routes: Routes = [
  {
    path: 'tabs',
    canActivate: [customerOnly],
    canActivateChild: [customerOnly],
    loadComponent: () => import('./tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: '', loadChildren: () => import('@kitafix/booking').then((m) => m.BOOKING_ROUTES) },
      { path: '', loadChildren: () => import('@kitafix/insights').then((m) => m.INSIGHTS_ROUTES) },
      ...ACCOUNT_ROUTES,
    ],
  },
  {
    path: 'ops',
    canActivate: [adminUsesAdminShell, technicianOnly],
    canActivateChild: [technicianOnly],
    loadComponent: () => import('./ops/ops-tabs.page').then((m) => m.OpsTabsPage),
    children: [
      { path: '', loadChildren: () => import('@kitafix/repair-ops').then((m) => m.REPAIR_OPS_ROUTES) },
      ...ACCOUNT_ROUTES,
    ],
  },
  {
    path: 'admin',
    canActivate: [adminOnly],
    canActivateChild: [adminOnly],
    loadComponent: () => import('./admin/admin-tabs.page').then((m) => m.AdminTabsPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: '', loadChildren: () => import('@kitafix/insights').then((m) => m.INSIGHTS_ADMIN_ROUTES) },
      { path: '', loadChildren: () => import('@kitafix/repair-ops').then((m) => m.REPAIR_OPS_ROUTES) },
      {
        path: 'accounts',
        loadComponent: () =>
          import('../../libs/accounts/src/lib/pages/accounts-list/accounts-list').then((m) => m.AccountsListPage),
      },
      {
        path: 'accounts/roles',
        loadComponent: () =>
          import('../../libs/accounts/src/lib/pages/roles-management/roles-management').then((m) => m.RolesManagementPage),
      },
      {
        path: 'accounts/profile/:id',
        loadComponent: () =>
          import('../../libs/accounts/src/lib/pages/account-profile/account-profile').then((m) => m.AccountProfilePage),
      },
      ...ACCOUNT_ROUTES,
    ],
  },

  // Team 1 - signed-out pages
  {
    path: 'accounts-login',
    canActivate: [accountsLoggedInRedirect],
    loadComponent: () =>
      import('../../libs/accounts/src/lib/pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: 'accounts-signup',
    canActivate: [accountsLoggedInRedirect],
    loadComponent: () =>
      import('../../libs/accounts/src/lib/pages/signup/signup').then((m) => m.SignupPage),
  },
  {
    path: 'accounts-forgot-password',
    loadComponent: () =>
      import('../../libs/accounts/src/lib/pages/forgot-password/forgot-password').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'accounts-reset-password',
    canActivate: [accountsRecoveryGuard],
    loadComponent: () =>
      import('../../libs/accounts/src/lib/pages/reset-password/reset-password').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'accounts-verify-email',
    loadComponent: () =>
      import('../../libs/accounts/src/lib/pages/verify-email/verify-email').then((m) => m.VerifyEmailPage),
  },

  // Team 1's addresses for pages that are now inside a shell (old links keep working).
  { path: 'accounts-my-account', redirectTo: toOwnShell('account') },
  { path: 'accounts-edit-profile', redirectTo: toOwnShell('account/edit') },
  { path: 'accounts-change-password', redirectTo: toOwnShell('account/password') },
  { path: 'accounts-list', redirectTo: '/admin/accounts' },
  { path: 'accounts-roles', redirectTo: '/admin/accounts/roles' },
  { path: 'accounts-profile/:id', redirectTo: '/admin/accounts/profile/:id' },

  { path: '', redirectTo: 'accounts-login', pathMatch: 'full' },
  { path: '**', redirectTo: 'accounts-login' },
];
