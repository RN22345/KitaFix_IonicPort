import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTextarea,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { statusMeta } from '@kitafix/booking';
import { RepairStatus } from '@kitafix/shared-types';
import { LeaveReviewService } from '../../services/leave-review.service';
import { MAX_COMMENT_LENGTH, MAX_REVIEW_DELETES, ReviewRuleError, localDay, minutesLeft, starText } from '../../models/review.model';

@Component({
  selector: 'app-leave-review',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LeaveReviewService],
  imports: [IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTextarea, IonToolbar],
  templateUrl: './leave-review.page.html',
  styleUrl: './leave-review.page.scss',
})
export class LeaveReviewPage {
  private readonly data = inject(LeaveReviewService);
  private readonly route = inject(ActivatedRoute);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  readonly maxComment = MAX_COMMENT_LENGTH;
  readonly choices = [1, 2, 3, 4, 5];
  readonly stars = starText;
  readonly day = localDay;

  readonly phase = this.data.phase;
  readonly error = this.data.error;
  readonly repair = this.data.repair;
  readonly review = this.data.review;
  readonly deletesLeft = this.data.deletesLeft;

  readonly rating = signal(0);
  readonly comment = signal('');
  readonly editing = signal(false);
  readonly busy = signal(false);
  private readonly now = signal(Date.now());
  private clock?: ReturnType<typeof setInterval>;

  readonly canReview = computed(() => this.repair()?.status === 'completed');
  readonly canSend = computed(() => this.rating() >= 1 && !this.busy());
  readonly minutes = computed(() => {
    const r = this.review();
    return r ? minutesLeft(r, this.now()) : 0;
  });

  /** Reminder shown near Delete / Send review once the customer has started using up their deletes. */
  readonly deleteNote = computed(() => {
    const left = this.deletesLeft();
    if (left === null || left >= MAX_REVIEW_DELETES) return null;
    if (left <= 0) {
      return `You have used all ${MAX_REVIEW_DELETES} deletes for this repair, so a review on it can no longer be deleted by you.`;
    }
    return `You have ${left} delete${left === 1 ? '' : 's'} left for this repair.`;
  });

  constructor() {
    const repairId = this.route.snapshot.paramMap.get('repairId') ?? '';
    void this.data.load(repairId);
  }

  /** Keeps "x min left to change" counting while the page is open. */
  ionViewWillEnter(): void {
    this.now.set(Date.now());
    this.clock = setInterval(() => this.now.set(Date.now()), 30_000);
  }

  ionViewWillLeave(): void {
    clearInterval(this.clock);
  }

  statusLabel(status: string): string {
    return statusMeta(status as RepairStatus).label;
  }

  onComment(event: Event): void {
    this.comment.set((event as CustomEvent<{ value?: string | null }>).detail.value ?? '');
  }

  async send(): Promise<void> {
    await this.run(async () => {
      await this.data.submit(this.rating(), this.comment());
      this.rating.set(0);
      this.comment.set('');
      this.now.set(Date.now());
    }, 'Thank you! Your review was sent.');
  }

  startEdit(): void {
    const r = this.review();
    if (!r) return;
    this.now.set(Date.now());
    this.rating.set(r.rating);
    this.comment.set(r.comment ?? '');
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
  }

  async saveEdit(): Promise<void> {
    await this.run(async () => {
      await this.data.edit(this.rating(), this.comment());
      this.editing.set(false);
    }, 'Your review was updated.');
  }

  async confirmDelete(): Promise<void> {
    const left = this.deletesLeft();
    const base = 'This permanently removes your review and any reply attached to it.';
    const last = left === 1;
    const alert = await this.alerts.create({
      header: last ? 'This is your last delete' : 'Delete your review?',
      message: last
        ? `${base} After this, the next review you post on this repair can no longer be deleted by you.`
        : left === null
          ? base
          : `${base} You have ${left} deletes left for this repair, including this one.`,
      buttons: [
        { text: 'Keep it', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.run(async () => {
              await this.data.remove();
              this.rating.set(0);
              this.comment.set('');
            }, 'Your review was deleted.');
          },
        },
      ],
    });
    await alert.present();
  }

  private async run(action: () => Promise<void>, success: string): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      await this.toast(success, 'success');
    } catch (error) {
      this.now.set(Date.now());
      this.editing.set(false);
      await this.toast(error instanceof ReviewRuleError ? error.message : 'Something went wrong. Please try again.', 'danger');
    } finally {
      this.busy.set(false);
    }
  }

  private async toast(message: string, color: 'success' | 'danger'): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2600, color, position: 'top' });
    await t.present();
  }
}