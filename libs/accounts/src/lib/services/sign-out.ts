import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AccountsAuthService } from './accounts-auth';

/** The one way to leave an account: the account page, the top bars and deactivation use it. */
@Injectable({ providedIn: 'root' })
export class SignOutService {
  private readonly auth = inject(AccountsAuthService);
  private readonly router = inject(Router);

  async signOut(): Promise<void> {
    if (!navigator.onLine) throw new Error("You're offline. Connect to the internet to log out.");
    await this.auth.logout();
    await this.restartAtLogin();
  }

  /** Every team keeps the signed-in user's data in app-wide services, so start the app fresh. */
  async restartAtLogin(): Promise<void> {
    await this.router.navigate(['/accounts-login'], { replaceUrl: true });
    window.location.reload();
  }
}
