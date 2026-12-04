import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { StaffBarComponent } from '../shell/staff-bar.component';

/**
 * Technician shell (/ops): Team 3's repair queue and the technician's own account.
 * Admins use the same Team 3 screens inside /admin.
 * NOTE: IonTabs renders its own <ion-router-outlet>. Do NOT add another one here.
 */
@Component({
  selector: 'app-ops-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs, StaffBarComponent],
  template: `
    <app-staff-bar home="/ops" title="Technician"></app-staff-bar>
    <div class="shell">
      <ion-tabs>
        <ion-tab-bar slot="bottom">
          <ion-tab-button tab="repair-queue" href="/ops/repair-queue">
            <ion-icon name="construct-outline"></ion-icon>
            <ion-label>Repairs</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="account" href="/ops/account">
            <ion-icon name="person-circle-outline"></ion-icon>
            <ion-label>Account</ion-label>
          </ion-tab-button>
        </ion-tab-bar>
      </ion-tabs>
    </div>
  `,
  styleUrl: '../shell/shell.scss',
})
export class OpsTabsPage {}
