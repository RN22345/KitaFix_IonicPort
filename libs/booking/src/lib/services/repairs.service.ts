import { Injectable, computed, inject, signal } from '@angular/core';
import { RepairStatus } from '@kitafix/shared-types';
import { BookingDraft } from '../models/booking-draft.model';
import { BookingError, bookingErrorMessage } from '../models/booking-error';
import { PublicReview, ServiceOption, TechnicianOption } from '../models/catalog.model';
import {
  MAX_ACTIVE_BOOKINGS,
  Repair,
  activeRepairCount,
  pastDevices,
  shortRepairId,
  statusMeta,
} from '../models/repair.model';
import { RepairsRepository } from '../data-access/repositories/repairs.repository';
import { ServicesGateway } from '../data-access/gateways/services.gateway';
import { TechniciansGateway } from '../data-access/gateways/technicians.gateway';
import { ReviewsGateway } from '../data-access/gateways/reviews.gateway';
import { CHOICE_UNAVAILABLE_MESSAGE } from '../data-access/postgrest-errors';
import { CurrentUserService } from '../data-access/session/current-user.service';
import { RepairsRealtimeService } from './repairs-realtime.service';

/** One entry in the dashboard bell (a status change pushed from the shop). */
export interface RepairNotification {
  id: string;
  repairId: string;
  message: string;
  at: string;
  read: boolean;
}

/**
 * Facade used by the three booking screens.
 * Screens never talk to the repository or the gateways directly
 * (except the reschedule modal, which reuses this facade too).
 */
@Injectable({ providedIn: 'root' })
export class RepairsService {
  private readonly repository = inject(RepairsRepository);
  private readonly techniciansGateway = inject(TechniciansGateway);
  private readonly reviewsGateway = inject(ReviewsGateway);
  private readonly servicesGateway = inject(ServicesGateway);
  private readonly currentUserService = inject(CurrentUserService);
  private readonly realtime = inject(RepairsRealtimeService);

  readonly currentUser = this.currentUserService.user;
  readonly myRepairs = signal<Repair[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** Stars this customer gave, by repair id (Team 4's public.reviews). */
  readonly myRatings = signal<ReadonlyMap<string, number>>(new Map());
  readonly technicianOptions = signal<TechnicianOption[]>([]);
  readonly serviceOptions = signal<ServiceOption[]>([]);
  /** Text typed in the Repairs search box (kept while switching tabs). */
  readonly searchTerm = signal('');
  readonly notifications = signal<RepairNotification[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((item) => !item.read).length);
  /** Devices this customer brought in before, newest first (one-tap picks on New Booking). */
  readonly myDevices = computed(() => pastDevices(this.myRepairs()));
  /** Anti-spam: how many more bookings the customer may make right now (0 = locked). */
  readonly bookingsLeft = computed(() =>
    Math.max(0, MAX_ACTIVE_BOOKINGS - activeRepairCount(this.myRepairs())),
  );
  readonly maxActiveBookings = MAX_ACTIVE_BOOKINGS;

  readonly statusCounts = computed<Record<RepairStatus, number>>(() => {
    const counts: Record<RepairStatus, number> = {
      pending: 0,
      in_progress: 0,
      testing: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const repair of this.myRepairs()) {
      counts[repair.status] += 1;
    }
    return counts;
  });

  private loadPromise: Promise<void> | null = null;

  /** Safe to call from every screen: only loads once. */
  ensureLoaded(): Promise<void> {
    this.loadPromise ??= this.loadEverything();
    return this.loadPromise;
  }

  /** Retry button on the error banner. */
  retryLoad(): Promise<void> {
    this.loadPromise = this.loadEverything();
    return this.loadPromise;
  }

  private async loadEverything(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const user = await this.currentUserService.load();
      await Promise.all([this.refreshMyRepairs(), this.loadPickers(), this.refreshMyRatings()]);
      this.realtime.watchCustomer(
        user.id,
        (repair) => this.applyRealtimeRepair(repair),
        (repairId) => this.myRepairs.update((repairs) => repairs.filter((item) => item.id !== repairId)),
      );
    } catch (error) {
      this.error.set(bookingErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  async refreshMyRepairs(): Promise<void> {
    const user = this.currentUserService.user();
    if (!user) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      this.myRepairs.set(await this.repository.listByCustomer(user.id));
    } catch (error) {
      this.error.set(bookingErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * The shop menu and technicians as they are now (the admin can switch either
   * off at any time). Throws when the menu cannot load: nothing can be booked without it.
   */
  async loadPickers(): Promise<void> {
    const [services, technicians, ratings] = await Promise.all([
      this.servicesGateway.listActive(),
      // The technician is optional and ratings are a nice-to-have: the form works without them.
      this.techniciansGateway.listActive().catch(() => [] as TechnicianOption[]),
      this.reviewsGateway.technicianRatings().catch(() => new Map<string, { rating: number; review_count: number }>()),
    ]);
    this.serviceOptions.set(services);
    this.technicianOptions.set(technicians.map((technician) => ({ ...technician, ...ratings.get(technician.id) })));
  }

  /** Call when coming back to Repairs: the review page belongs to another module. */
  async refreshMyRatings(): Promise<void> {
    const user = this.currentUserService.user();
    if (!user) return;
    try {
      this.myRatings.set(await this.reviewsGateway.myRatings(user.id));
    } catch {
      // Nice-to-have: the cards just keep their "Rate this repair" hint.
    }
  }

  /** Newest reviews from all customers, anonymous (Home). Empty on any error. */
  async recentReviews(limit = 6): Promise<PublicReview[]> {
    try {
      return await this.reviewsGateway.recent(limit);
    } catch {
      return [];
    }
  }

  async createBooking(draft: BookingDraft): Promise<Repair> {
    const user = this.currentUserService.user();
    if (!user) {
      throw new BookingError('NOT_ALLOWED', 'You must be signed in before booking a repair.');
    }
    // The form may have been open for a while: check the choices against the shop's current lists.
    await this.loadPickers();
    const serviceGone = !this.serviceOptions().some((item) => item.id === draft.service_id);
    const technicianGone =
      !!draft.technician_id && !this.technicianOptions().some((item) => item.id === draft.technician_id);
    if (serviceGone || technicianGone) {
      throw new BookingError('INVALID_INPUT', CHOICE_UNAVAILABLE_MESSAGE);
    }
    const created = await this.repository.create(draft, user.id);
    // The realtime INSERT can arrive before this call returns: never add the row twice.
    this.myRepairs.update((repairs) => [created, ...repairs.filter((item) => item.id !== created.id)]);
    return created;
  }

  async cancelRepair(repairId: string): Promise<Repair> {
    const user = this.currentUserService.user();
    if (!user) {
      throw new BookingError('NOT_ALLOWED', 'You must be signed in.');
    }
    const updated = await this.repository.cancel(repairId, user.id);
    this.replaceRepair(updated);
    return updated;
  }

  async rescheduleRepair(repairId: string, bookingDate: string, bookingTime: string): Promise<Repair> {
    const user = this.currentUserService.user();
    if (!user) {
      throw new BookingError('NOT_ALLOWED', 'You must be signed in.');
    }
    const updated = await this.repository.reschedule(repairId, user.id, bookingDate, bookingTime);
    this.replaceRepair(updated);
    return updated;
  }

  takenSlots(location: string, bookingDate: string, excludeRepairId?: string): Promise<string[]> {
    return this.repository.takenSlots(location, bookingDate, excludeRepairId);
  }

  private replaceRepair(repair: Repair): void {
    this.myRepairs.update((repairs) =>
      repairs.map((item) => (item.id === repair.id ? repair : item)),
    );
  }

  markAllNotificationsRead(): void {
    this.notifications.update((items) => items.map((item) => ({ ...item, read: true })));
  }

  /** Realtime update from the database (or nothing in mock mode). */
  private applyRealtimeRepair(repair: Repair): void {
    const previous = this.myRepairs().find((item) => item.id === repair.id);
    if (previous && previous.status !== repair.status) {
      this.pushNotification(repair);
    }
    this.myRepairs.update((repairs) => {
      const index = repairs.findIndex((item) => item.id === repair.id);
      if (index === -1) {
        return [repair, ...repairs];
      }
      const copy = [...repairs];
      copy[index] = repair;
      return copy;
    });
  }

  private pushNotification(repair: Repair): void {
    const label = statusMeta(repair.status).label.toLowerCase();
    const entry: RepairNotification = {
      id: crypto.randomUUID(),
      repairId: repair.id,
      message: `${repair.device_brand} ${repair.device_model} (${shortRepairId(repair.id)}) is now ${label}.`,
      at: new Date().toISOString(),
      read: false,
    };
    this.notifications.update((items) => [entry, ...items].slice(0, 20));
  }
}
