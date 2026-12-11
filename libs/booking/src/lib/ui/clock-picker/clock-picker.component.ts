import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { formatTime, normalizeTime, timeToMinutes } from '../../models/repair.model';

/** A bookable slot split into 24-hour parts. */
interface SlotEntry {
  slot: string;
  hour24: number;
  minute: number;
}

/** One number on the dial. */
interface ClockMark {
  key: string;
  label: string;
  aria: string;
  hour24: number;
  /** Set on minute marks; hour marks have none. */
  slot: string | null;
  x: number;
  y: number;
  disabled: boolean;
  selected: boolean;
}

/** Hour numbers that are not shop hours: shown faintly so the dial still reads as a clock. */
interface ClockFace {
  key: string;
  label: string;
  x: number;
  y: number;
}

/** How far from the centre the numbers sit, as a percentage of the dial. */
const OUTER = 38;
/** Second ring, only used if two shop hours share a number (9 AM and 9 PM). */
const INNER = 24;

const pad2 = (value: number) => String(value).padStart(2, '0');
const hour12 = (hour24: number) => hour24 % 12 || 12;
const period = (hour24: number) => (hour24 < 12 ? 'AM' : 'PM');

/** Dial position for an angle in degrees (0 = 12 o'clock, clockwise). */
function dialPoint(angle: number, radius: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return {
    x: Number((radius * Math.sin(radians)).toFixed(2)),
    y: Number((-radius * Math.cos(radians)).toFixed(2)),
  };
}

/**
 * Analog time picker for booking and reschedule. One dial, no AM/PM switch:
 * the shop's hours (9-11 and 1-5) never share a number, so each number on the
 * dial is exactly one hour and the readout shows AM or PM for it. If the shop
 * ever has two hours on one number, the afternoon one moves to an inner ring.
 * Hours with several slots (e.g. 9:00 and 9:30) then ask for the minutes.
 */
@Component({
  selector: 'app-clock-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="clock-picker" role="group" aria-label="Time">
      <div class="clock-readout" aria-live="polite">
        <button
          type="button"
          class="seg"
          [class.active]="phase() === 'hour'"
          aria-label="Change hour"
          (click)="phase.set('hour')"
        >
          {{ readout().hour }}
        </button>
        <span class="colon" aria-hidden="true">:</span>
        <button
          type="button"
          class="seg"
          [class.active]="phase() === 'minute'"
          [disabled]="!canBrowseMinutes()"
          aria-label="Change minutes"
          (click)="showMinutes()"
        >
          {{ readout().minute }}
        </button>
        <span class="period-label">{{ readout().period }}</span>
      </div>

      <div class="clock" role="radiogroup" [attr.aria-label]="phase() === 'hour' ? 'Hour' : 'Minutes'">
        @if (hand(); as h) {
          <span class="hand" aria-hidden="true" [style.--angle]="h.angle + 'deg'" [style.--len]="h.length + '%'"></span>
        }
        @if (phase() === 'hour') {
          @for (face of faces(); track face.key) {
            <span class="clock-face" aria-hidden="true" [style.--x]="face.x + '%'" [style.--y]="face.y + '%'">
              {{ face.label }}
            </span>
          }
        }
        @for (mark of marks(); track mark.key) {
          <button
            type="button"
            role="radio"
            class="clock-mark"
            [style.--x]="mark.x + '%'"
            [style.--y]="mark.y + '%'"
            [class.selected]="mark.selected"
            [attr.aria-checked]="mark.selected"
            [attr.aria-label]="mark.aria"
            [disabled]="mark.disabled"
            (click)="pick(mark)"
          >
            {{ mark.label }}
          </button>
        }
      </div>

      <p class="field-hint">
        @if (phase() === 'hour') {
          Open {{ openFrom() }} to {{ openTo() }}. Tap an hour.
        } @else {
          Now tap the minutes.
        }
      </p>
    </div>
  `,
  styles: [
    `
      .clock-picker {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--kf-line);
        border-radius: 22px;
        background: var(--kf-surface);
        box-shadow: var(--kf-shadow);
        animation: kf-rise var(--kf-slow) var(--kf-ease) backwards;
      }
      .field-hint {
        margin: 0;
        font-size: 0.78rem;
        color: var(--kf-muted);
      }
      .clock-readout {
        display: flex;
        align-items: center;
        gap: 0.15rem;
        color: var(--kf-text);
        font-size: 2rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .colon {
        color: var(--kf-muted);
      }
      .seg {
        min-width: 3.4rem;
        padding: 0.1rem 0.4rem;
        border: 0;
        border-radius: 13px;
        background: transparent;
        color: var(--kf-muted);
        font: inherit;
        cursor: pointer;
        transition:
          background var(--kf-fast),
          color var(--kf-fast);
      }
      .seg.active {
        background: var(--kf-accent-soft);
        color: var(--kf-accent);
      }
      .seg:disabled {
        cursor: default;
      }
      .seg:focus-visible {
        outline: 2px solid var(--kf-accent);
        outline-offset: 2px;
      }
      .period-label {
        min-width: 2.2rem;
        margin-left: 0.6rem;
        color: var(--kf-muted);
        font-size: 0.95rem;
        font-weight: 600;
      }
      .clock {
        position: relative;
        width: 100%;
        max-width: 17rem;
        aspect-ratio: 1;
        border: 1.5px solid var(--kf-line);
        border-radius: 50%;
        background: var(--kf-surface-2);
      }
      /* Pivot of the hand. */
      .clock::after {
        content: '';
        position: absolute;
        z-index: 2;
        top: 50%;
        left: 50%;
        width: 10px;
        height: 10px;
        margin: -5px 0 0 -5px;
        border-radius: 50%;
        background: var(--kf-accent);
      }
      .hand {
        position: absolute;
        z-index: 1;
        bottom: 50%;
        left: calc(50% - 1px);
        width: 2px;
        height: var(--len, 38%);
        border-radius: 2px;
        background: var(--kf-accent);
        transform: rotate(var(--angle, 0deg));
        transform-origin: bottom center;
        transition: transform var(--kf-slow) var(--kf-ease);
      }
      .clock-face,
      .clock-mark {
        position: absolute;
        top: calc(50% + var(--y, 0%));
        left: calc(50% + var(--x, 0%));
        display: grid;
        place-items: center;
        width: 2.6rem;
        height: 2.6rem;
        transform: translate(-50%, -50%);
        font-size: 0.9rem;
        font-weight: 600;
      }
      /* Not a shop hour: a faint number, not a button. */
      .clock-face {
        z-index: 3;
        color: var(--kf-muted);
        opacity: 0.35;
        pointer-events: none;
      }
      .clock-mark {
        z-index: 3;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: var(--kf-text);
        font-family: inherit;
        cursor: pointer;
        animation: kf-fade var(--kf-fast) var(--kf-ease) backwards;
        transition:
          background var(--kf-fast),
          color var(--kf-fast);
      }
      .clock-mark:hover:not(:disabled):not(.selected) {
        background: var(--kf-accent-soft);
      }
      .clock-mark.selected {
        background: var(--kf-gradient);
        color: var(--kf-on-hero);
        box-shadow: 0 8px 16px -8px var(--kf-accent);
        animation: kf-pop var(--kf-slow) var(--kf-ease);
      }
      .clock-mark:disabled {
        opacity: 0.45;
        text-decoration: line-through;
        cursor: not-allowed;
      }
      .clock-mark:focus-visible {
        outline: 2px solid var(--kf-accent);
        outline-offset: 2px;
      }
      @media (prefers-reduced-motion: reduce) {
        .hand {
          transition: none;
        }
        .clock-mark,
        .clock-mark.selected {
          animation: none;
        }
      }
    `,
  ],
})
export class ClockPickerComponent {
  /** Every hour the shop takes bookings, as "HH:MM". */
  readonly slots = input.required<readonly string[]>();
  /** The slots that can still be picked. */
  readonly free = input.required<readonly string[]>();
  readonly selected = input('');
  readonly picked = output<string>();

  readonly phase = signal<'hour' | 'minute'>('hour');
  /** The hour (0-23) whose minutes are showing. */
  private readonly browsingHour = signal<number | null>(null);

  constructor() {
    // The page cleared the time (new date or branch): back to the hours.
    effect(() => {
      if (!this.selected()) {
        untracked(() => {
          this.phase.set('hour');
          this.browsingHour.set(null);
        });
      }
    });
  }

  private readonly entries = computed<SlotEntry[]>(() =>
    this.slots().map((slot) => {
      const minutes = timeToMinutes(slot);
      return { slot, hour24: Math.floor(minutes / 60), minute: minutes % 60 };
    }),
  );

  private readonly hours = computed(() => [...new Set(this.entries().map((entry) => entry.hour24))].sort((a, b) => a - b));

  /** True when two shop hours share a number on the dial (e.g. 9 AM and 9 PM). */
  private readonly needsInnerRing = computed(() => {
    const numbers = this.hours().map((hour) => hour % 12);
    return new Set(numbers).size !== numbers.length;
  });

  private ringOf(hour24: number): number {
    return this.needsInnerRing() && hour24 >= 12 ? INNER : OUTER;
  }

  private readonly selectedEntry = computed<SlotEntry | null>(() => {
    const time = this.selected();
    if (!time) return null;
    const chosen = normalizeTime(time);
    return this.entries().find((entry) => normalizeTime(entry.slot) === chosen) ?? null;
  });

  private readonly freeSet = computed(() => new Set(this.free().map((slot) => normalizeTime(slot))));

  private isFree(slot: string): boolean {
    return this.freeSet().has(normalizeTime(slot));
  }

  readonly openFrom = computed(() => (this.slots().length ? formatTime(this.slots()[0]) : ''));
  readonly openTo = computed(() => (this.slots().length ? formatTime(this.slots()[this.slots().length - 1]) : ''));

  private readonly displayHour = computed<number | null>(() =>
    this.phase() === 'minute' ? this.browsingHour() : (this.selectedEntry()?.hour24 ?? null),
  );

  readonly canBrowseMinutes = computed(() => {
    const hour = this.displayHour();
    return hour !== null && this.entries().filter((entry) => entry.hour24 === hour).length > 1;
  });

  readonly readout = computed(() => {
    const hour = this.displayHour();
    const selected = this.selectedEntry();
    return {
      hour: hour === null ? '--' : String(hour12(hour)),
      minute: hour !== null && selected?.hour24 === hour ? pad2(selected.minute) : '--',
      period: hour === null ? '' : period(hour),
    };
  });

  /** Dial numbers that are not shop hours (12, 6, 7, 8 for 9-5). */
  readonly faces = computed<ClockFace[]>(() => {
    const used = new Set(this.hours().map((hour) => hour % 12));
    return Array.from({ length: 12 }, (_, index) => index + 1)
      .filter((hour) => !used.has(hour % 12))
      .map((hour) => ({ key: `f-${hour}`, label: String(hour), ...dialPoint((hour % 12) * 30, OUTER) }));
  });

  readonly marks = computed<ClockMark[]>(() => {
    const entries = this.entries();
    const selected = this.selectedEntry();

    if (this.phase() === 'minute') {
      const browsing = this.browsingHour();
      return entries
        .filter((entry) => entry.hour24 === browsing)
        .map((entry) => ({
          key: `m-${entry.slot}`,
          label: pad2(entry.minute),
          aria: formatTime(entry.slot),
          hour24: entry.hour24,
          slot: entry.slot,
          ...dialPoint(entry.minute * 6, OUTER),
          disabled: !this.isFree(entry.slot),
          selected: selected?.slot === entry.slot,
        }));
    }

    return this.hours().map((hour24) => {
      const inHour = entries.filter((entry) => entry.hour24 === hour24);
      return {
        key: `h-${hour24}`,
        label: String(hour12(hour24)),
        aria: `${hour12(hour24)} ${period(hour24)}`,
        hour24,
        slot: null,
        ...dialPoint((hour24 % 12) * 30, this.ringOf(hour24)),
        disabled: inHour.every((entry) => !this.isFree(entry.slot)),
        selected: selected?.hour24 === hour24,
      };
    });
  });

  /** Where the hand points; null while nothing on this face is picked. */
  readonly hand = computed<{ angle: number; length: number } | null>(() => {
    const selected = this.selectedEntry();
    if (!selected) return null;
    if (this.phase() === 'minute') {
      return this.browsingHour() === selected.hour24 ? { angle: selected.minute * 6, length: OUTER } : null;
    }
    return { angle: (selected.hour24 % 12) * 30, length: this.ringOf(selected.hour24) };
  });

  showMinutes(): void {
    const hour = this.displayHour();
    if (hour === null || !this.canBrowseMinutes()) return;
    this.browsingHour.set(hour);
    this.phase.set('minute');
  }

  /** An hour books its only slot, or opens the minutes for that hour. */
  pick(mark: ClockMark): void {
    if (mark.disabled) return;
    if (mark.slot) {
      this.picked.emit(mark.slot);
      return;
    }
    const inHour = this.entries().filter((entry) => entry.hour24 === mark.hour24);
    if (inHour.length === 1) {
      this.picked.emit(inHour[0].slot);
      return;
    }
    this.browsingHour.set(mark.hour24);
    this.phase.set('minute');
  }
}
