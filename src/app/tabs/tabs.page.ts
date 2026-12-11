import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { ProfileService } from '@kitafix/accounts';
import { RepairsService, TopNavComponent } from '@kitafix/booking';
import { signOutFromShell } from '../shell/sign-out';

/**
 * Customer shell (/tabs): Home, Book, Repairs (Team 2) and Account (Team 1's pages).
 * The Account tab shows the customer's photo or initial; it is the only way to the
 * account pages here (the top bar has no account menu).
 * NOTE: IonTabs renders its own <ion-router-outlet>. Do NOT add another one here.
 */
@Component({
  selector: 'app-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs, TopNavComponent],
  template: `
    <app-top-nav [photo]="profiles.profile.profilePictureUrl" (signOut)="signOut()"></app-top-nav>
    <div class="shell">
      <ion-tabs>
        <ion-tab-bar slot="bottom">
          <ion-tab-button tab="dashboard" href="/tabs/dashboard">
            <ion-icon name="home-outline"></ion-icon>
            <ion-label>Home</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="new-booking" href="/tabs/new-booking" class="book">
            <ion-icon name="add-circle-outline"></ion-icon>
            <ion-label>Book</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="my-repairs" href="/tabs/my-repairs">
            <ion-icon name="list-outline"></ion-icon>
            <ion-label>Repairs</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="account" href="/tabs/account">
            <span class="tab-avatar" aria-hidden="true">
              @if (photo() && photo() !== failedPhoto()) {
                <img [src]="photo()" alt="" (error)="failedPhoto.set(photo())" />
              } @else {
                {{ initial() }}
              }
            </span>
            <ion-label>Account</ion-label>
          </ion-tab-button>
        </ion-tab-bar>
      </ion-tabs>
    </div>
  `,
  styleUrl: '../shell/shell.scss',
})
export class TabsPage {
  protected readonly profiles = inject(ProfileService);
  private readonly booking = inject(RepairsService);
  protected readonly signOut = signOutFromShell();

  protected readonly photo = computed(() => this.profiles.profile.profilePictureUrl ?? '');
  /** A photo that failed to load: show the initial instead. */
  protected readonly failedPhoto = signal('');
  protected readonly initial = computed(() => {
    const name = this.profiles.profile.firstName || this.booking.currentUser()?.full_name || '';
    return name.trim().charAt(0).toUpperCase() || 'K';
  });
}
