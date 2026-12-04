import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { StatusBadgeComponent } from '@kitafix/booking';
import { localDay } from '../../../models/review.model';
import { AdminInsightsService } from '../../../services/admin-insights.service';

@Component({
  selector: 'app-insights-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, IonIcon, IonRefresher, IonRefresherContent, RouterLink, StatusBadgeComponent],
  templateUrl: './overview.page.html',
  styleUrl: '../admin.shared.scss',
})
export class OverviewPage {
  private readonly data = inject(AdminInsightsService);
  readonly error = this.data.error;
  readonly loading = this.data.loading;
  readonly day = localDay;
  readonly summary = this.data.summary;
  readonly latest = this.data.latestRepairs;
  readonly totalRepairs = this.data.totalRepairs;
  readonly needsReply = this.data.needsReply;

  /** Ionic keeps this page alive between visits: read the numbers again unless they are under 30 seconds old. */
  ionViewWillEnter(): void {
    void this.data.loadIfStale();
  }

  async refresh(event: Event): Promise<void> {
    await this.data.load();
    (event as CustomEvent).detail.complete();
  }

  count(status: string): number {
    return this.data.statuses().find((s) => s.status === status)?.repairCount ?? 0;
  }
}
