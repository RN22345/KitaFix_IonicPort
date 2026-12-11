import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { formatTime, normalizeTime } from '../../models/repair.model';

/**
 * Time picker for booking and reschedule: one button per shop hour, morning and
 * afternoon together. Hours that are taken or already started are greyed out.
 */
@Component({
  selector: 'app-hour-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hours" role="radiogroup" aria-label="Time">
      @for (slot of slots(); track slot) {
        <button
          type="button"
          role="radio"
          class="hour"
          [class.selected]="isSelected(slot)"
          [attr.aria-checked]="isSelected(slot)"
          [disabled]="!free().includes(slot)"
          (click)="picked.emit(slot)"
        >
          {{ label(slot) }}
        </button>
      }
    </div>
  `,
  styles: [
    `
      .hours {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
        gap: 0.5rem;
      }
      .hour {
        padding: 0.7rem 0.4rem;
        border: 1px solid var(--kf-line);
        border-radius: 14px;
        background: var(--kf-surface);
        color: var(--kf-text);
        font: inherit;
        font-size: 0.9rem;
        font-weight: 600;
        box-shadow: var(--kf-shadow);
        cursor: pointer;
        transition:
          transform var(--kf-fast) var(--kf-ease),
          border-color var(--kf-fast);
      }
      .hour:not(:disabled):hover {
        border-color: var(--kf-accent);
      }
      .hour:not(:disabled):active {
        transform: scale(0.95);
      }
      .hour.selected {
        border-color: transparent;
        background: var(--kf-gradient);
        color: var(--kf-on-accent);
      }
      .hour:disabled {
        background: var(--kf-surface-2);
        color: var(--kf-muted);
        box-shadow: none;
        opacity: 0.55;
        text-decoration: line-through;
        cursor: not-allowed;
      }
    `,
  ],
})
export class HourGridComponent {
  /** Every hour the shop takes bookings, as "HH:MM". */
  readonly slots = input.required<readonly string[]>();
  /** The hours that can still be picked. */
  readonly free = input.required<readonly string[]>();
  readonly selected = input('');
  readonly picked = output<string>();

  isSelected(slot: string): boolean {
    return !!this.selected() && normalizeTime(this.selected()) === normalizeTime(slot);
  }

  label(slot: string): string {
    return formatTime(slot);
  }
}
