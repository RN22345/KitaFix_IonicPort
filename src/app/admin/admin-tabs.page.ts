import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { StaffBarComponent } from '../shell/staff-bar.component';

/**
 * Admin shell (/admin): every admin screen of Teams 1, 3 and 4 under one tab bar.
 *   Overview, Insights - Team 4    Repairs, Services - Team 3    Accounts - Team 1
 * NOTE: IonTabs renders its own <ion-router-outlet>. Do NOT add another one here.
 */
@Component({
  selector: 'app-admin-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs, StaffBarComponent],
  template: `
    <app-staff-bar home="/admin" title="Admin"></app-staff-bar>
    <div class="shell">
      <ion-tabs>
        <ion-tab-bar slot="bottom">
          <ion-tab-button tab="overview" href="/admin/overview">
            <ion-icon name="home-outline"></ion-icon>
            <ion-label>Overview</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="repair-queue" href="/admin/repair-queue">
            <ion-icon name="construct-outline"></ion-icon>
            <ion-label>Repairs</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="service-catalog" href="/admin/service-catalog">
            <ion-icon name="pricetag-outline"></ion-icon>
            <ion-label>Services</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="insights" href="/admin/insights">
            <ion-icon name="bar-chart-outline"></ion-icon>
            <ion-label>Insights</ion-label>
          </ion-tab-button>
          <ion-tab-button tab="accounts" href="/admin/accounts">
            <ion-icon name="people-outline"></ion-icon>
            <ion-label>Accounts</ion-label>
          </ion-tab-button>
        </ion-tab-bar>
      </ion-tabs>
    </div>
  `,
  styleUrl: '../shell/shell.scss',
})
export class AdminTabsPage {}
