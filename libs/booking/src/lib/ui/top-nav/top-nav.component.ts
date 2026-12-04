import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonPopover } from '@ionic/angular';
import { BarActionsComponent } from '@kitafix/theme';
import { RepairsService } from '../../services/repairs.service';

/**
 * REMOVE-CANDIDATE 3 (docs/Removal_Candidates.md): the location is kept only in this browser. Booking
 * asks for a branch and never reads it.
 */
const LOCATION_KEY = 'kf-customer-location';

function readLocation(): string {
  try {
    return localStorage.getItem(LOCATION_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * Top bar of the customer tabs: brand, location, notifications, then the shared
 * light/dark button and account menu. The account page itself is the Account tab.
 */
@Component({
  selector: 'app-top-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarActionsComponent, IonIcon, IonPopover],
  template: `
    <header class="kf-bar">
      <button type="button" class="kf-bar__brand" (click)="go('/tabs/dashboard')" aria-label="KitaFix home">
        <img src="assets/logo-light.png" alt="" />
      </button>

      <button type="button" id="nav-location" class="loc" aria-label="Change your location">
        <span class="loc-pin"><ion-icon name="location-outline"></ion-icon></span>
        <span class="loc-text">
          <small>Your location</small>
          <strong>{{ location() || 'Not set' }}</strong>
        </span>
        <ion-icon name="chevron-down-outline" class="caret"></ion-icon>
      </button>

      <button type="button" id="nav-bell" class="kf-bar__btn" aria-label="Notifications">
        <ion-icon name="notifications-outline"></ion-icon>
        @if (unreadCount() > 0) {
          <span class="count">{{ unreadCount() > 9 ? '9+' : unreadCount() }}</span>
        }
      </button>

      <kf-bar-actions
        [name]="user()?.full_name ?? ''"
        [detail]="user()?.email ?? 'Customer'"
        [photo]="photo()"
        accountUrl="/tabs/account"
        (signOut)="signOut.emit()"
      ></kf-bar-actions>
    </header>

    <!-- Notifications -->
    <ion-popover trigger="nav-bell" triggerAction="click" class="kf-popover" #bell (didDismiss)="markAllRead()">
      <ng-template>
        <div class="pop">
          <div class="pop-head">
            <h3>Notifications</h3>
            @if (unreadCount() > 0) {
              <span class="pill">{{ unreadCount() }} new</span>
            }
          </div>
          @for (item of notifications(); track item.id) {
            <button type="button" class="note" [class.unread]="!item.read" (click)="bell.dismiss(); go('/tabs/my-repairs')">
              <span class="note-ico"><ion-icon name="construct-outline"></ion-icon></span>
              <span class="note-body">
                <strong>Repair update</strong>
                <span>{{ item.message }}</span>
                <small>{{ timeAgo(item.at) }}</small>
              </span>
            </button>
          } @empty {
            <div class="pop-empty">
              <ion-icon name="notifications-outline"></ion-icon>
              <p>You're all caught up.<br />Repair updates will show up here.</p>
            </div>
          }
        </div>
      </ng-template>
    </ion-popover>

    <!-- Location -->
    <ion-popover trigger="nav-location" triggerAction="click" class="kf-popover" #locPop>
      <ng-template>
        <div class="pop">
          <div class="pop-head"><h3>Your location</h3></div>
          <label class="field">
            <ion-icon name="location-outline"></ion-icon>
            <input
              #locInput
              type="text"
              maxlength="60"
              placeholder="City or barangay"
              [value]="location()"
              (keydown.enter)="saveLocation(locInput.value); locPop.dismiss()"
            />
          </label>
          <button type="button" class="soft-btn" (click)="detectLocation()" [disabled]="locating()">
            <ion-icon name="locate-outline"></ion-icon>
            {{ locating() ? 'Finding you...' : 'Use my current location' }}
          </button>
          @if (locationError()) {
            <p class="err">{{ locationError() }}</p>
          }
          <button type="button" class="solid-btn" (click)="saveLocation(locInput.value); locPop.dismiss()">Save location</button>
        </div>
      </ng-template>
    </ion-popover>
  `,
  styles: [
    `
      button {
        font-family: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .loc {
        flex: 1 1 0;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.3rem 0.65rem 0.3rem 0.35rem;
        border: 1px solid var(--kf-line);
        border-radius: 999px;
        background: var(--kf-surface-2);
        color: var(--kf-text);
        text-align: left;
        transition:
          border-color var(--kf-fast),
          transform var(--kf-fast) var(--kf-ease);
      }
      .loc:hover {
        border-color: var(--kf-accent);
      }
      .loc:active {
        transform: scale(0.98);
      }
      .loc-pin {
        flex: none;
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--kf-accent-soft);
        color: var(--kf-accent);
        font-size: 1.05rem;
      }
      .loc-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        line-height: 1.15;
      }
      .loc-text small,
      .loc-text strong {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .loc-text small {
        font-size: 0.64rem;
        color: var(--kf-muted);
        font-weight: 500;
      }
      .loc-text strong {
        font-size: 0.8rem;
        font-weight: 600;
      }
      @media (max-width: 400px) {
        .loc .caret {
          display: none;
        }
      }
      .caret {
        flex: none;
        color: var(--kf-muted);
        font-size: 0.9rem;
      }
      .count {
        position: absolute;
        top: -3px;
        right: -3px;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        border-radius: 999px;
        background: var(--kf-danger);
        color: var(--kf-on-accent);
        font-size: 0.65rem;
        font-weight: 700;
        line-height: 18px;
        text-align: center;
        border: 2px solid var(--kf-surface);
        animation: kf-pop var(--kf-slow) var(--kf-ease);
      }

      /* Popovers */
      .pop {
        padding: 0.4rem;
        color: var(--kf-text);
        font-family: var(--kf-font);
      }
      .pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.65rem 0.7rem 0.5rem;
      }
      .pop-head h3 {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
      }
      .pill {
        padding: 0.18rem 0.55rem;
        border-radius: 999px;
        background: var(--kf-accent-soft);
        color: var(--kf-accent);
        font-size: 0.7rem;
        font-weight: 700;
      }
      .note {
        display: flex;
        gap: 0.7rem;
        width: 100%;
        padding: 0.6rem 0.7rem;
        border: 0;
        border-radius: 14px;
        background: transparent;
        color: inherit;
        text-align: left;
        transition: background var(--kf-fast);
      }
      .note:hover {
        background: var(--kf-surface-2);
      }
      .note.unread {
        background: var(--kf-accent-soft);
      }
      .note-ico {
        flex: none;
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 12px;
        background: var(--kf-surface-2);
        color: var(--kf-accent);
        font-size: 1.1rem;
      }
      .note-body {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        font-size: 0.8rem;
      }
      .note-body strong {
        font-size: 0.85rem;
      }
      .note-body small {
        color: var(--kf-muted);
      }
      .pop-empty {
        padding: 1.6rem 1rem 1.8rem;
        text-align: center;
        color: var(--kf-muted);
        font-size: 0.82rem;
      }
      .pop-empty ion-icon {
        font-size: 2rem;
        opacity: 0.6;
      }
      .field {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin: 0.2rem 0.5rem 0.6rem;
        padding: 0.6rem 0.8rem;
        border: 1px solid var(--kf-line);
        border-radius: 14px;
        background: var(--kf-surface-2);
        color: var(--kf-muted);
      }
      .field:focus-within {
        border-color: var(--kf-accent);
      }
      .field input {
        flex: 1;
        min-width: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--kf-text);
        font: inherit;
        font-size: 0.9rem;
      }
      .soft-btn,
      .solid-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        width: calc(100% - 1rem);
        margin: 0 0.5rem 0.5rem;
        padding: 0.7rem 1rem;
        border: 0;
        border-radius: 14px;
        font-size: 0.86rem;
        font-weight: 600;
      }
      .soft-btn {
        background: var(--kf-accent-soft);
        color: var(--kf-accent);
      }
      .solid-btn {
        background: var(--kf-accent);
        color: var(--kf-on-accent);
      }
      .soft-btn:disabled {
        opacity: 0.6;
      }
      .err {
        margin: 0 0.8rem 0.6rem;
        color: var(--kf-danger);
        font-size: 0.76rem;
      }
    `,
  ],
})
export class TopNavComponent implements OnInit {
  private readonly booking = inject(RepairsService);
  private readonly router = inject(Router);

  /** Profile picture of the signed-in customer (owned by Team 1). */
  readonly photo = input<string | undefined>('');
  /** The app shell signs out: every role does it the same way. */
  readonly signOut = output<void>();

  readonly user = this.booking.currentUser;
  readonly notifications = this.booking.notifications;
  readonly unreadCount = this.booking.unreadCount;

  readonly location = signal(readLocation());
  readonly locating = signal(false);
  readonly locationError = signal('');

  ngOnInit(): void {
    void this.booking.ensureLoaded();
  }

  markAllRead(): void {
    this.booking.markAllNotificationsRead();
  }

  go(url: string): void {
    void this.router.navigateByUrl(url);
  }

  saveLocation(value: string): void {
    const clean = value.trim().slice(0, 60);
    this.location.set(clean);
    this.locationError.set('');
    try {
      localStorage.setItem(LOCATION_KEY, clean);
    } catch {
      // Not remembered on this device.
    }
  }

  detectLocation(): void {
    if (!('geolocation' in navigator)) {
      this.locationError.set('Location is not available on this device. Type it instead.');
      return;
    }
    this.locating.set(true);
    this.locationError.set('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(2);
        const lng = position.coords.longitude.toFixed(2);
        this.saveLocation(`Near ${lat}, ${lng}`);
        this.locating.set(false);
      },
      () => {
        this.locating.set(false);
        this.locationError.set('Could not get your location. Please type it instead.');
      },
      { timeout: 8000 },
    );
  }

  timeAgo(iso: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
  }
}
