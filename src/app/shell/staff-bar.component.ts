import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountsAuthService, ProfileService } from '@kitafix/accounts';
import { BarActionsComponent } from '@kitafix/theme';
import { signOutFromShell } from './sign-out';

/** Top bar of the technician and admin shells. The customer one is Team 2's app-top-nav. */
@Component({
  selector: 'app-staff-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarActionsComponent, RouterLink],
  template: `
    <header class="kf-bar">
      <a class="kf-bar__brand" [routerLink]="home()" aria-label="KitaFix home">
        <img src="assets/logo-light.png" alt="" />
      </a>
      <p class="kf-bar__title">
        <small>{{ title() }}</small>
        <strong>{{ name() }}</strong>
      </p>
      <kf-bar-actions
        [name]="name()"
        [detail]="auth.account?.email ?? ''"
        [photo]="profiles.profile.profilePictureUrl"
        [accountUrl]="home() + '/account'"
        (signOut)="signOut()"
      ></kf-bar-actions>
    </header>
  `,
})
export class StaffBarComponent {
  /** Root of the shell this bar is in: '/ops' or '/admin'. */
  readonly home = input.required<string>();
  readonly title = input.required<string>();

  protected readonly auth = inject(AccountsAuthService);
  protected readonly profiles = inject(ProfileService);
  protected readonly signOut = signOutFromShell();
  protected readonly name = computed(() => {
    const { firstName, lastName } = this.profiles.profile;
    return `${firstName} ${lastName}`.trim() || 'KitaFix';
  });
}
