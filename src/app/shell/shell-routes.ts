import { inject } from '@angular/core';
import { CanActivateFn, RedirectFunction, Router, Routes } from '@angular/router';
import { AccountRole, AccountsAuthService } from '@kitafix/accounts';

const SHELL: Record<AccountRole, string> = { customer: '/tabs', technician: '/ops', admin: '/admin' };

/**
 * Team 1's own account pages, shown inside the tabs of every role:
 * /tabs/account, /ops/account, /admin/account (+ /edit, /password).
 */
export const ACCOUNT_ROUTES: Routes = [
  {
    path: 'account',
    loadComponent: () =>
      import('../../../libs/accounts/src/lib/pages/my-account/my-account').then((m) => m.MyAccountPage),
  },
  {
    path: 'account/edit',
    loadComponent: () =>
      import('../../../libs/accounts/src/lib/pages/edit-profile/edit-profile').then((m) => m.EditProfilePage),
  },
  {
    path: 'account/password',
    loadComponent: () =>
      import('../../../libs/accounts/src/lib/pages/change-password/change-password').then((m) => m.ChangePasswordPage),
  },
];

/**
 * Team 1's pages link to /accounts-my-account and friends without knowing about
 * the shells. Those addresses open the same page inside the user's own tabs.
 */
export function toOwnShell(page: string): RedirectFunction {
  return async () => {
    const auth = inject(AccountsAuthService); // inject() only works before the first await
    try {
      return `${SHELL[await auth.getAccountRole()]}/${page}`;
    } catch {
      return '/accounts-login';
    }
  };
}

/** /ops is the technician's shell. An admin gets the same screen in the admin tabs. */
export const adminUsesAdminShell: CanActivateFn = async (_route, state) => {
  const auth = inject(AccountsAuthService);
  const router = inject(Router);
  try {
    const isAdmin = (await auth.getAccountRole()) === 'admin';
    return isAdmin ? router.parseUrl(state.url.replace(/^\/ops/, '/admin')) : true;
  } catch {
    return true; // not signed in: the role guard on the same route handles it
  }
};
