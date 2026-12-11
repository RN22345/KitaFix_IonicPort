import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonDatetime,
  IonHeader,
  IonIcon,
  IonModal,
  IonNote,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { BOOKING_CONFIG } from '../../data-access/config';
import { BookingError, bookingErrorMessage } from '../../models/booking-error';
import {
  Repair,
  formatBookingDate,
  formatTime,
  isOpenDay,
  isSunday,
  nextOpenDate,
  normalizeTime,
  slotHasStarted,
  toLocalIsoDate,
} from '../../models/repair.model';
import { RepairsService } from '../../services/repairs.service';
import { ClockPickerComponent } from '../clock-picker/clock-picker.component';

/**
 * Recommended feature: reschedule a pending booking.
 * Only hours that are still free at that location are offered (not the hour it
 * already has, nor hours that have started); the database constraint is still
 * the final check (SQLSTATE 23P01 -> friendly message).
 */
@Component({
  selector: 'app-reschedule-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonButton,
    IonButtons,
    IonContent,
    IonDatetime,
    IonHeader,
    IonIcon,
    IonModal,
    IonNote,
    IonSpinner,
    IonTitle,
    IonToolbar,
    ClockPickerComponent,
  ],
  template: `
    <ion-modal class="kf-modal" [isOpen]="isOpen()" (didDismiss)="isOpen.set(false)">
      <ng-template>
        <ion-header>
          <ion-toolbar>
            <ion-title>Reschedule booking</ion-title>
            <ion-buttons slot="end">
              <ion-button (click)="close()">Close</ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>

        <ion-content class="ion-padding">
          @if (repair(); as current) {
            <p class="summary">
              {{ current.device_brand }} {{ current.device_model }} &middot; {{ current.location }}
            </p>
            <p class="current-slot">
              Now: {{ formatBookingDate(current.booking_date) }}, {{ formatTime(current.booking_time) }}
            </p>
          }

          <ion-datetime
            presentation="date"
            [min]="minDate()"
            [isDateEnabled]="isOpenDay"
            [value]="bookingDate()"
            (ionChange)="onDateChange($event)"
          ></ion-datetime>

          <p class="group-label">New time</p>
          <app-clock-picker
            [slots]="slotTimes"
            [free]="loadingSlots() ? [] : freeSlots()"
            [selected]="bookingTime()"
            (picked)="bookingTime.set($event)"
          ></app-clock-picker>

          @if (loadingSlots()) {
            <div class="inline-loading">
              <ion-spinner name="crescent"></ion-spinner>
              <span>Checking available hours...</span>
            </div>
          } @else if (freeSlots().length === 0) {
            <ion-note color="warning">No free hours left that day at this location.</ion-note>
          }

          @if (error(); as message) {
            <ion-note color="danger" class="error">{{ message }}</ion-note>
          }

          <div class="actions">
            <ion-button
              expand="block"
              [disabled]="saving() || loadingSlots() || !bookingTime()"
              (click)="confirm()"
            >
              @if (saving()) {
                <ion-spinner name="dots"></ion-spinner>
              } @else {
                <ion-icon slot="start" name="save-outline"></ion-icon>
                Save new schedule
              }
            </ion-button>
          </div>
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  styles: [
    `
      .summary {
        margin: 0 0 0.25rem;
        font-weight: 600;
      }
      .current-slot {
        margin: 0 0 1rem;
        color: var(--kf-muted);
        font-size: 0.9rem;
      }
      .group-label {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        font-weight: 700;
      }
      app-clock-picker {
        display: block;
        margin-bottom: 0.5rem;
      }
      ion-datetime {
        --background: var(--kf-surface);
        max-width: none;
        margin-bottom: 1rem;
        border: 1px solid var(--kf-line);
        border-radius: 22px;
      }
      .inline-loading {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: var(--kf-muted);
        font-size: 0.9rem;
        padding-top: 0.25rem;
      }
      .error {
        display: block;
        padding-top: 0.5rem;
      }
      .actions {
        padding-top: 1rem;
      }
    `,
  ],
})
export class RescheduleModalComponent {
  readonly isOpen = model(false);
  readonly repair = input<Repair | null>(null);
  readonly done = output<Repair>();

  private readonly bookingService = inject(RepairsService);
  private readonly config = inject(BOOKING_CONFIG);

  /** Set each time the sheet opens: the page behind it can stay alive past midnight. */
  readonly minDate = signal(toLocalIsoDate(new Date()));
  readonly bookingDate = signal('');
  readonly bookingTime = signal('');
  readonly takenSlots = signal<string[]>([]);
  readonly loadingSlots = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly slotTimes = this.config.slotTimes;
  /** Sundays are greyed out in the date picker: the shop is closed. */
  readonly isOpenDay = isOpenDay;

  readonly freeSlots = computed(() => {
    const date = this.bookingDate();
    if (isSunday(date)) return [];
    const current = this.repair();
    const taken = this.takenSlots().map((slot) => normalizeTime(slot));
    if (current && current.booking_date === date) taken.push(normalizeTime(current.booking_time));
    return this.config.slotTimes.filter((slot) => !taken.includes(slot) && !slotHasStarted(date, slot));
  });

  protected readonly formatTime = formatTime;
  protected readonly formatBookingDate = formatBookingDate;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const current = this.repair();
      if (open && current) {
        const today = toLocalIsoDate(new Date());
        this.minDate.set(today);
        const start = current.booking_date < today ? today : current.booking_date;
        this.bookingDate.set(nextOpenDate(new Date(`${start}T00:00:00`)));
        this.bookingTime.set('');
        this.error.set(null);
        // untracked: loadSlots() reads bookingDate(). Tracked, every date the customer
        // picked ran this effect again and put the old date back.
        untracked(() => void this.loadSlots());
      }
    });
  }

  onDateChange(event: Event): void {
    const value = (event as CustomEvent<{ value?: string | string[] | null }>).detail?.value;
    const date = Array.isArray(value) ? value[0] : value;
    if (!date) {
      return;
    }
    this.bookingDate.set(date.slice(0, 10));
    this.bookingTime.set('');
    void this.loadSlots();
  }

  async loadSlots(): Promise<void> {
    const current = this.repair();
    const date = this.bookingDate();
    if (!current || !date) {
      return;
    }
    this.loadingSlots.set(true);
    try {
      const taken = await this.bookingService.takenSlots(current.location, date, current.id);
      // Another day was picked meanwhile: that request fills the list.
      if (this.bookingDate() !== date) return;
      this.takenSlots.set(taken);
    } catch (error) {
      if (this.bookingDate() === date) this.error.set(bookingErrorMessage(error));
    } finally {
      if (this.bookingDate() === date) this.loadingSlots.set(false);
    }
  }

  async confirm(): Promise<void> {
    const current = this.repair();
    const date = this.bookingDate();
    const time = this.bookingTime();
    if (!current || !date || !time) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    try {
      const updated = await this.bookingService.rescheduleRepair(current.id, date, time);
      this.done.emit(updated);
      this.isOpen.set(false);
    } catch (error) {
      this.error.set(bookingErrorMessage(error));
      if (error instanceof BookingError && error.code === 'SLOT_TAKEN') {
        this.bookingTime.set('');
        await this.loadSlots();
      }
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.isOpen.set(false);
  }
}
