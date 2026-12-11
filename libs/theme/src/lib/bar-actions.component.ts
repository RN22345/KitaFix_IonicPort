import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonPopover } from '@ionic/angular';
import { ThemeService } from './theme.service';

/**
 * Right end of every top bar (customer, technician, admin): the light/dark
 * button and the account menu (My account, Sign out). The customer shell hides
 * the account menu (showAccount = false): its Account tab is the way in there.
 * Layout classes (kf-bar__*) are in src/global.scss. The shell decides where the
 * account page is and how to sign out, so this stays free of any team's code.
 */
@Component({
  selector: 'kf-bar-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonPopover],
  template: `
    <button
      type="button"
      class="kf-bar__btn"
      (click)="theme.toggle()"
      [attr.aria-label]="theme.mode() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
    >
      <ion-icon [name]="theme.mode() === 'dark' ? 'sunny-outline' : 'moon-outline'"></ion-icon>
    </button>

    @if (showAccount()) {
      <button type="button" class="kf-bar__avatar" aria-label="Your account" aria-haspopup="menu" (click)="open($event)">
        @if (photo() && !photoFailed()) {
          <img [src]="photo()" alt="" (error)="photoFailed.set(true)" />
        } @else {
          {{ initial() }}
        }
      </button>

      <ion-popover class="kf-popover" [isOpen]="menuOpen()" [event]="menuEvent" (didDismiss)="menuOpen.set(false)">
        <ng-template>
          <div class="kf-menu">
            <p class="kf-menu__who">
              <strong>{{ name() || 'Your account' }}</strong>
              <small>{{ detail() }}</small>
            </p>
            <button type="button" (click)="goToAccount()"><ion-icon name="person-outline"></ion-icon> My account</button>
            <button type="button" class="danger" (click)="leave()">
              <ion-icon name="log-out-outline"></ion-icon> Sign out
            </button>
          </div>
        </ng-template>
      </ion-popover>
    }
  `,
  styles: [
    `
      :host {
        flex: none;
        display: flex;
        align-items: center;
        gap: 0.4rem;
      }
    `,
  ],
})
export class BarActionsComponent {
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  readonly name = input('');
  /** Second line of the menu: email or role. */
  readonly detail = input('');
  readonly photo = input<string | undefined>('');
  readonly accountUrl = input.required<string>();
  /** False hides the avatar and its menu (the customer shell has an Account tab). */
  readonly showAccount = input(true);
  readonly signOut = output<void>();

  protected readonly menuOpen = signal(false);
  protected readonly photoFailed = signal(false);
  protected readonly initial = computed(() => this.name().trim().charAt(0).toUpperCase() || 'K');
  protected menuEvent?: Event;

  open(event: Event): void {
    this.menuEvent = event;
    this.menuOpen.set(true);
  }

  goToAccount(): void {
    this.menuOpen.set(false);
    void this.router.navigateByUrl(this.accountUrl());
  }

  leave(): void {
    this.menuOpen.set(false);
    this.signOut.emit();
  }
}
