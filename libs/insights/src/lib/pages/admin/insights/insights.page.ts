import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent, IonLabel, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton,
} from '@ionic/angular';
import { AdminInsightsService } from '../../../services/admin-insights.service';
import { AdminReviewsPage } from '../reviews/reviews.page';
import { ReportsPage } from '../reports/reports.page';

type View = 'reviews' | 'reports';

/** The "Insights" tab: one page with a Reviews | Reports toggle (as in the wireframe). */
@Component({
  selector: 'app-insights-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonContent, IonLabel, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton,
    AdminReviewsPage, ReportsPage,
  ],
  template: `
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <div class="kf-page">
        <ion-segment class="kf-segment" [value]="view()" (ionChange)="onView($event)">
          <ion-segment-button value="reviews"><ion-label>Reviews</ion-label></ion-segment-button>
          <ion-segment-button value="reports"><ion-label>Reports</ion-label></ion-segment-button>
        </ion-segment>
        @if (view() === 'reviews') {
          <app-insights-reviews-view />
        } @else {
          <app-insights-reports-view />
        }
      </div>
    </ion-content>
  `,
  styles: ['ion-segment { margin-bottom: 14px; }'],
})
export class InsightsPage {
  private readonly data = inject(AdminInsightsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly view = signal<View>('reviews');

  constructor() {
    // The page stays alive between visits: follow ?view=reports every time, not only the first.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((query) => this.view.set(query.get('view') === 'reports' ? 'reports' : 'reviews'));
  }

  ionViewWillEnter(): void {
    void this.data.loadIfStale();
  }

  async refresh(event: Event): Promise<void> {
    await this.data.load();
    (event as CustomEvent).detail.complete();
  }

  onView(event: Event): void {
    const view: View = (event as CustomEvent<{ value?: string }>).detail.value === 'reports' ? 'reports' : 'reviews';
    if (view === this.view()) return;
    this.view.set(view);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'reports' ? view : null },
      replaceUrl: true,
    });
  }
}
