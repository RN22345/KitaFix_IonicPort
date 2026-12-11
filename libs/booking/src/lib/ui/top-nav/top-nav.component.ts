import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonPopover } from '@ionic/angular';
import { BarActionsComponent } from '@kitafix/theme';
import { BranchPreferenceService } from '../../services/branch-preference.service';
import { RepairsService } from '../../services/repairs.service';

/**
 * Top bar of the customer tabs: brand, the customer's branch, notifications, then
 * the shared light/dark button. The account pages are behind the Account tab.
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

      <button type="button" id="nav-location" class="loc" aria-label="Change your branch">
        <span class="loc-pin"><ion-icon name="storefront-outline"></ion-icon></span>
        <span class="loc-text">
          <small>Your branch</small>
          <strong>{{ branch() || 'Pick a branch' }}</strong>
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
        [showAccount]="false"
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

    <!-- Branch -->
    <ion-popover trigger="nav-location" triggerAction="click" class="kf-popover" #locPop>
      <ng-template>
        <div class="pop">
          <div class="pop-head"><h3>Your branch</h3></div>
          <p class="pop-note">The booking form starts with this branch.</p>
          <div class="branches" role="radiogroup" aria-label="Branch">
            @for (name of branches; track name) {
              <button
                type="button"
                role="radio"
                class="branch"
                [class.on]="branch() === name"
                [attr.aria-checked]="branch() === name"
                (click)="pickBranch(name); locPop.dismiss()"
              >
                <ion-icon [name]="branch() === name ? 'radio-button-on' : 'radio-button-off'"></ion-icon>
                <span>{{ name }}</span>
                @if (nearestKm() !== null && branch() === name) {
                  <small>{{ nearestKm() }} km</small>
                }
              </button>
            }
          </div>
          @if (canFindNearest) {
            <button type="button" class="soft-btn" (click)="findNearest()" [disabled]="locating()">
              <ion-icon name="locate-outline"></ion-icon>
              {{ locating() ? 'Finding you...' : 'Find my nearest branch' }}
            </button>
            <p class="pop-note">Your location stays on this phone.</p>
          }
          @if (locationError()) {
            <p class="err">{{ locationError() }}</p>
          }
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
      .pop-note {
        margin: 0 0.8rem 0.6rem;
        color: var(--kf-muted);
        font-size: 0.74rem;
      }
      .branches {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin: 0 0.5rem 0.6rem;
      }
      .branch {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.65rem 0.8rem;
        border: 1px solid var(--kf-line);
        border-radius: 14px;
        background: var(--kf-surface-2);
        color: var(--kf-text);
        font-size: 0.88rem;
        font-weight: 600;
        text-align: left;
      }
      .branch span {
        flex: 1;
      }
      .branch small {
        color: var(--kf-muted);
        font-weight: 500;
      }
      .branch ion-icon {
        color: var(--kf-muted);
        font-size: 1.1rem;
      }
      .branch.on {
        border-color: var(--kf-accent);
        background: var(--kf-accent-soft);
      }
      .branch.on ion-icon {
        color: var(--kf-accent);
      }
      .soft-btn {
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

  private readonly branchPref = inject(BranchPreferenceService);
  readonly branches = this.branchPref.branches;
  readonly branch = this.branchPref.branch;
  readonly canFindNearest = this.branchPref.canFindNearest;
  /** Distance to the branch "Find my nearest branch" picked; null after a manual pick. */
  readonly nearestKm = signal<number | null>(null);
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

  pickBranch(name: string): void {
    this.branchPref.set(name);
    this.nearestKm.set(null);
    this.locationError.set('');
  }

  async findNearest(): Promise<void> {
    this.locating.set(true);
    this.locationError.set('');
    try {
      const found = await this.branchPref.findNearest();
      this.nearestKm.set(Math.round(found.km * 10) / 10);
    } catch (error) {
      this.locationError.set(error instanceof Error ? error.message : 'Could not find your nearest branch.');
    } finally {
      this.locating.set(false);
    }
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
