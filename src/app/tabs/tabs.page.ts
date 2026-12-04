import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { ProfileService } from '@kitafix/accounts';
import { TopNavComponent } from '@kitafix/booking';
import { signOutFromShell } from '../shell/sign-out';

/**
 * Customer shell (/tabs): Home, Book, Repairs (Team 2) and Account (Team 1's pages).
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
            <ion-icon name="person-circle-outline"></ion-icon>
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
  protected readonly signOut = signOutFromShell();
}
