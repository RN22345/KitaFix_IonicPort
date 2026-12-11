import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonDatetime,
  IonHeader,
  IonIcon,
  IonInput,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { BOOKING_CONFIG } from '../../data-access/config';
import { DeviceCatalogService } from '../../data-access/device-catalog/device-catalog.service';
import {
  DeviceSuggestion,
  browseModels,
  findBrand,
  listedDevice,
  searchBrands,
  searchDevices,
  searchModels,
} from '../../data-access/device-catalog/device-search';
import { BookingDraft } from '../../models/booking-draft.model';
import { BookingError, bookingErrorMessage } from '../../models/booking-error';
import {
  ISSUE_DEFINITIONS,
  IssueFlagKey,
  PastDevice,
  Repair,
  formatBookingDate,
  formatTime,
  isActiveRepair,
  isIssueKey,
  isOpenDay,
  nextOpenDate,
  normalizeTime,
  shortRepairId,
  slotHasStarted,
  toLocalIsoDate,
} from '../../models/repair.model';
import { estimatePrice, formatCurrency } from '../../pricing/price-estimate';
import { issueCoveredBy, serviceForIssues, suggestService } from '../../pricing/service-match';
import { BranchPreferenceService } from '../../services/branch-preference.service';
import { RepairsService } from '../../services/repairs.service';
import { ClockPickerComponent } from '../../ui/clock-picker/clock-picker.component';
import { StatusBadgeComponent } from '../../ui/status-badge/status-badge.component';
import {
  atLeastOneIssue,
  notPastDate,
  trimmedRequired,
} from '../../validation/booking.validators';

/** Tomorrow, or Monday when tomorrow is a Sunday. */
function defaultBookingDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return nextOpenDate(tomorrow);
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Past-device chips shown before "Show more". */
const DEVICE_CHIP_LIMIT = 6;

/**
 * Is the typed device acceptable?
 *   listed  - brand + model are in the catalog
 *   past    - a device this customer booked before (may be unlisted)
 *   manual  - "Not in the list" is ticked, or the catalog could not load
 *   brand / model - not in the list: pick one, or tick "Not in the list"
 */
type DeviceCheck = 'empty' | 'listed' | 'past' | 'manual' | 'brand' | 'model';

/**
 * New Booking in 3 steps: Device (what and what's wrong) -> Schedule (branch,
 * date, time) -> Review (summary, optional technician, estimate).
 * The customer never picks a "service": it follows from the issues
 * (serviceForIssues) because the issue chips already say the same thing.
 */
@Component({
  selector: 'app-new-booking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    IonButton,
    IonContent,
    IonDatetime,
    IonHeader,
    IonIcon,
    IonInput,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonTextarea,
    IonTitle,
    IonToolbar,
    StatusBadgeComponent,
    ClockPickerComponent,
  ],
  templateUrl: './new-booking.page.html',
  styleUrl: './new-booking.page.scss',
})
export class NewBookingPage implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly booking = inject(RepairsService);
  private readonly deviceCatalog = inject(DeviceCatalogService);
  private readonly config = inject(BOOKING_CONFIG);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastController);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly branchPref = inject(BranchPreferenceService);

  @ViewChild(IonContent) private content?: IonContent;
  @ViewChild('modelInput') private modelInput?: IonInput;

  readonly steps = ['Device', 'Schedule', 'Review'] as const;
  readonly step = signal(0);
  /** Which way the last step change went, for the slide animation. */
  readonly direction = signal<'forward' | 'back'>('forward');
  readonly isLastStep = computed(() => this.step() === this.steps.length - 1);

  readonly locations = this.config.locations;
  readonly slotTimes = this.config.slotTimes;
  readonly services = this.booking.serviceOptions;
  readonly technicians = this.booking.technicianOptions;
  readonly myDevices = this.booking.myDevices;
  readonly currency = this.config.currency;
  readonly issueOptions = ISSUE_DEFINITIONS;

  // ---------- anti-spam limit ----------
  readonly maxActive = this.booking.maxActiveBookings;
  readonly bookingsLeft = this.booking.bookingsLeft;
  readonly activeRepairs = computed(() => this.booking.myRepairs().filter((repair) => isActiveRepair(repair)));
  /** Repairs are loaded, so the limit below is real (not "0 repairs while loading"). */
  readonly loaded = signal(false);
  /** The booking that was just made: shows the success screen. */
  readonly booked = signal<Repair | null>(null);
  readonly locked = computed(() => this.loaded() && this.bookingsLeft() === 0 && !this.booked());
  /** The shop menu could not load: nothing can be booked until it does. */
  readonly loadError = computed(() =>
    this.loaded() && this.services().length === 0
      ? (this.booking.error() ?? 'The shop has no services open for booking right now.')
      : null,
  );
  readonly retrying = signal(false);

  readonly minDate = toLocalIsoDate(new Date());
  /** Sundays are greyed out in the date picker: the shop is closed. */
  readonly isOpenDay = isOpenDay;
  readonly saving = signal(false);
  /** True after a failed Next/Book press, so the current step shows its errors. */
  readonly showErrors = signal(false);
  readonly takenSlots = signal<string[]>([]);
  readonly loadingSlots = signal(false);
  readonly selectedDate = signal('');

  /** Which device field shows its list. */
  readonly activeField = signal<'brand' | 'model' | null>(null);
  private readonly brandQuery = signal('');
  private readonly modelQuery = signal('');
  /** "Not in the list" ticked: brand and model are typed freely. */
  readonly manualDevice = signal(false);
  readonly catalogReady = this.deviceCatalog.ready;
  readonly deviceCatalogFailed = this.deviceCatalog.failed;
  /** Typing freely: ticked, or the list could not load (offline first run). */
  readonly typingFreely = computed(() => this.manualDevice() || this.deviceCatalog.failed());
  readonly showAllDevices = signal(false);

  readonly form = this.formBuilder.group({
    device_brand: this.formBuilder.control('', [trimmedRequired]),
    device_model: this.formBuilder.control('', [trimmedRequired]),
    /** The six frozen issue flags (Module Plan v4 required feature 2): at least one. */
    issues: this.formBuilder.control<IssueFlagKey[]>([], [atLeastOneIssue]),
    /** Optional extra detail on top of the picked issues. */
    issue_description: this.formBuilder.control('', [Validators.maxLength(500)]),
    location: this.formBuilder.control(this.startBranch(), [trimmedRequired]),
    booking_date: this.formBuilder.control('', [Validators.required, notPastDate]),
    booking_time: this.formBuilder.control('', [Validators.required]),
    technician_id: this.formBuilder.control(''),
  });

  /** Signal mirror of the form value, so the template and computeds stay reactive. */
  readonly values = signal(this.form.getRawValue());

  private readonly takenSet = computed(
    () => new Set(this.takenSlots().map((slot) => normalizeTime(slot))),
  );
  readonly freeSlots = computed(() =>
    this.slotTimes.filter((slot) => !this.takenSet().has(slot) && !this.isPast(slot)),
  );

  // ---------- device lists ----------

  readonly shownDevices = computed(() =>
    this.showAllDevices() ? this.myDevices() : this.myDevices().slice(0, DEVICE_CHIP_LIMIT),
  );
  readonly hiddenDeviceCount = computed(() => this.myDevices().length - this.shownDevices().length);

  private readonly currentBrand = computed(() =>
    findBrand(this.deviceCatalog.catalog(), this.values().device_brand),
  );

  readonly brandSuggestions = computed(() => {
    const query = this.brandQuery();
    const results = searchBrands(this.deviceCatalog.catalog(), query, query.trim() ? 8 : 10);
    return results.length === 1 && sameText(results[0], query) ? [] : results;
  });

  /**
   * Models of the chosen brand: the whole brand (newest first) before typing,
   * matches after. With no known brand, search every brand ("iphone 13").
   */
  readonly modelSuggestions = computed<DeviceSuggestion[]>(() => {
    const catalog = this.deviceCatalog.catalog();
    const query = this.modelQuery();
    const brand = this.currentBrand();
    if (!brand) {
      return searchDevices(catalog, query);
    }
    const browsing = !query.trim() || brand.models.some((model) => sameText(model, query));
    const models = browsing ? browseModels(catalog, brand.name) : searchModels(catalog, brand.name, query, 30);
    return models.map((model) => ({ brand: brand.name, model }));
  });

  /** "1,532 Samsung models" heading above the list while browsing. */
  readonly modelListHeading = computed(() => {
    const brand = this.currentBrand();
    if (!brand) return '';
    const query = this.modelQuery().trim();
    const browsing = !query || brand.models.some((model) => sameText(model, query));
    const count = brand.models.length.toLocaleString();
    return browsing ? `${count} ${brand.name} models · type to narrow` : `${brand.name} models`;
  });

  readonly modelPlaceholder = computed(() =>
    this.currentBrand() ? 'Tap to choose, or start typing' : 'e.g. Galaxy A55, iPhone 13, Redmi Note 13',
  );

  readonly deviceCheck = computed<DeviceCheck>(() => {
    const { device_brand: brand, device_model: model } = this.values();
    if (!brand.trim() || !model.trim()) return 'empty';
    if (this.typingFreely() || !this.catalogReady()) return 'manual';
    if (listedDevice(this.deviceCatalog.catalog(), brand, model)) return 'listed';
    if (this.myDevices().some((device) => sameText(device.brand, brand) && sameText(device.model, model))) {
      return 'past';
    }
    return this.currentBrand() ? 'model' : 'brand';
  });
  readonly brandVerified = computed(() => !this.typingFreely() && !!this.currentBrand());
  readonly deviceVerified = computed(() => ['listed', 'past'].includes(this.deviceCheck()));

  // ---------- review ----------

  readonly pickedIssues = computed(() =>
    ISSUE_DEFINITIONS.filter((issue) => this.values().issues.includes(issue.key)),
  );
  /** The main job for the estimate; null when no service fixes the picked issues. */
  readonly mainService = computed(() => suggestService(this.services(), this.values().issues));
  /** What gets stored as repairs.service_id (required), see serviceForIssues. */
  private readonly bookingService = computed(() => serviceForIssues(this.services(), this.values().issues));
  readonly estimate = computed(() => estimatePrice(this.mainService(), this.values().issues));
  /** The picked issues the main service does not fix, with their fee. */
  readonly extraIssues = computed(() => {
    const covered = issueCoveredBy(this.mainService());
    return this.pickedIssues().filter((issue) => issue.key !== covered && issue.extraFee > 0);
  });

  constructor() {
    // A branch picked in the top bar becomes this form's branch, unless the
    // customer is already past the Device step (then their own pick stays).
    effect(() => {
      const branch = this.branchPref.branch();
      untracked(() => {
        if (!branch || this.step() > 0 || this.booked()) return;
        if (this.form.controls.location.value === branch) return;
        this.form.controls.location.setValue(branch);
        this.form.controls.booking_time.setValue('');
        if (this.loaded()) void this.loadSlots();
      });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.values.set(this.form.getRawValue());
    });
    // "Book again" on Repairs and the issue tiles on Home pass query params.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      void this.prefill({
        brand: params.get('brand'),
        model: params.get('model'),
        serviceId: params.get('service'),
        location: params.get('location'),
        issue: params.get('issue'),
      });
    });
  }

  /** Ionic keeps this page alive between visits: pick up menu and price changes. */
  ionViewWillEnter(): void {
    if (this.loaded()) void this.booking.loadPickers().catch(() => undefined);
  }

  async retryLoad(): Promise<void> {
    this.retrying.set(true);
    await this.booking.retryLoad();
    this.retrying.set(false);
    await this.loadSlots();
  }

  async ngOnInit(): Promise<void> {
    void this.deviceCatalog.load();
    await this.booking.ensureLoaded();
    this.loaded.set(true);
    this.applyDefaultDate();
    await this.loadSlots();
  }

  private async prefill(params: {
    brand: string | null;
    model: string | null;
    serviceId: string | null;
    location: string | null;
    issue: string | null;
  }): Promise<void> {
    const { brand, model, serviceId, location, issue } = params;
    if (!brand && !model && !serviceId && !location && !issue) {
      return;
    }
    await this.booking.ensureLoaded();
    this.booked.set(null);
    const controls = this.form.controls;
    if (brand) controls.device_brand.setValue(brand);
    if (model) controls.device_model.setValue(model);
    if (location && this.locations.includes(location)) {
      controls.location.setValue(location);
    }
    // An old booking's service says which issue it was for.
    const fromService = issueCoveredBy(this.services().find((item) => item.id === serviceId));
    const picked = [issue && isIssueKey(issue) ? issue : null, fromService].filter(
      (key): key is IssueFlagKey => key !== null,
    );
    if (picked.length > 0) {
      controls.issues.setValue([...new Set(picked)]);
    }
    this.setStep(0);
    await this.loadSlots();
  }

  // ---------- view helpers ----------

  money(amount: number): string {
    return formatCurrency(amount, this.currency);
  }

  prettyDate(date = this.values().booking_date): string {
    return date ? formatBookingDate(date) : '';
  }

  prettyTime(time: string): string {
    return formatTime(time);
  }

  shortId(id: string): string {
    return shortRepairId(id);
  }

  isTaken(slot: string): boolean {
    return this.takenSet().has(slot);
  }

  isPast(slot: string): boolean {
    return slotHasStarted(this.values().booking_date, slot);
  }

  isUnavailable(slot: string): boolean {
    return this.isTaken(slot) || this.isPast(slot);
  }

  /** Errors wait for Next: leaving a field half done is not a mistake yet. */
  isInvalid(controlName: keyof typeof this.form.controls): boolean {
    return this.showErrors() && this.form.controls[controlName].invalid;
  }

  /** The device is filled in but not in the list (and "Not in the list" is not ticked). */
  deviceProblem(): 'brand' | 'model' | null {
    const check = this.deviceCheck();
    if (check !== 'brand' && check !== 'model') return null;
    const touched = this.form.controls.device_model.touched || this.showErrors();
    return touched && this.activeField() === null ? check : null;
  }

  // ---------- step navigation ----------

  back(): void {
    if (this.step() > 0) {
      this.setStep(this.step() - 1);
    }
  }

  /** Stepper dots: only completed steps can be revisited. */
  jumpBack(index: number): void {
    if (index < this.step()) {
      this.setStep(index);
    }
  }

  async next(): Promise<void> {
    if (this.isLastStep()) {
      await this.submit();
      return;
    }
    if (!this.stepIsValid(this.step())) {
      this.touchStep(this.step());
      this.showErrors.set(true);
      return;
    }
    if (this.step() === 0) {
      this.useCatalogSpelling();
    }
    this.setStep(this.step() + 1);
  }

  setStep(index: number): void {
    this.direction.set(index < this.step() ? 'back' : 'forward');
    this.step.set(index);
    this.showErrors.set(false);
    this.activeField.set(null);
    void this.content?.scrollToTop(0);
  }

  private stepControls(step: number) {
    const c = this.form.controls;
    switch (step) {
      case 0:
        return [c.device_brand, c.device_model, c.issues, c.issue_description];
      case 1:
        return [c.location, c.booking_date, c.booking_time];
      default:
        return [c.technician_id];
    }
  }

  private stepIsValid(step: number): boolean {
    const controlsValid = this.stepControls(step).every((control) => control.valid);
    if (step === 0) {
      return controlsValid && ['listed', 'past', 'manual'].includes(this.deviceCheck());
    }
    return controlsValid;
  }

  private touchStep(step: number): void {
    this.stepControls(step).forEach((control) => control.markAsTouched());
  }

  // ---------- step 1: device and problem ----------

  isCurrentDevice(device: PastDevice): boolean {
    const v = this.values();
    return sameText(v.device_brand, device.brand) && sameText(v.device_model, device.model);
  }

  pickPastDevice(device: PastDevice): void {
    this.form.controls.device_brand.setValue(device.brand);
    this.form.controls.device_model.setValue(device.model);
    this.form.controls.device_brand.markAsTouched();
    this.form.controls.device_model.markAsTouched();
    this.brandQuery.set(device.brand);
    this.modelQuery.set(device.model);
    this.activeField.set(null);
  }

  toggleManualDevice(): void {
    this.manualDevice.update((value) => !value);
    this.activeField.set(null);
  }

  /** The button in the "isn't in our list" error: keep what was typed. */
  useAsTyped(): void {
    this.manualDevice.set(true);
  }

  openList(field: 'brand' | 'model', event?: Event): void {
    if (this.typingFreely()) return;
    // The fields are read-only here, so there is nothing to filter by: always show the full list.
    if (field === 'brand') this.brandQuery.set('');
    if (field === 'model') this.modelQuery.set('');
    this.activeField.set(field);
    // Bring the field to the top so its list has room above the keyboard.
    const target = event?.target as HTMLElement | null;
    target?.closest('.field')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  onBrandInput(event: Event): void {
    this.brandQuery.set(this.eventValue(event));
    if (!this.typingFreely()) this.activeField.set('brand');
  }

  onModelInput(event: Event): void {
    this.modelQuery.set(this.eventValue(event));
    if (!this.typingFreely()) this.activeField.set('model');
  }

  /** Picking a brand clears a model of another brand and opens the model list. */
  pickBrand(brand: string): void {
    const controls = this.form.controls;
    const keepModel = listedDevice(this.deviceCatalog.catalog(), brand, controls.device_model.value);
    controls.device_brand.setValue(brand);
    controls.device_brand.markAsTouched();
    if (!keepModel) {
      controls.device_model.setValue('');
      controls.device_model.markAsUntouched();
    }
    this.brandQuery.set(brand);
    this.modelQuery.set(controls.device_model.value);
    this.activeField.set(null);
    // Straight on to the model list.
    setTimeout(() => void this.modelInput?.setFocus(), 50);
  }

  pickDevice(item: DeviceSuggestion): void {
    this.form.controls.device_brand.setValue(item.brand);
    this.form.controls.device_model.setValue(item.model);
    this.form.controls.device_model.markAsTouched();
    this.brandQuery.set(item.brand);
    this.modelQuery.set(item.model);
    this.activeField.set(null);
  }

  closeSuggestions(): void {
    this.activeField.set(null);
  }

  /** Store the catalog's spelling ("samsung galaxy a55 5g" -> "Samsung" + "Galaxy A55 5G"). */
  private useCatalogSpelling(): void {
    if (this.typingFreely()) return;
    const v = this.form.controls;
    const listed = listedDevice(this.deviceCatalog.catalog(), v.device_brand.value, v.device_model.value);
    if (listed) {
      v.device_brand.setValue(listed.brand);
      v.device_model.setValue(listed.model);
    }
  }

  isIssuePicked(key: IssueFlagKey): boolean {
    return this.values().issues.includes(key);
  }

  toggleIssue(key: IssueFlagKey): void {
    const control = this.form.controls.issues;
    const picked = control.value;
    control.setValue(picked.includes(key) ? picked.filter((item) => item !== key) : [...picked, key]);
    control.markAsTouched();
  }

  // ---------- step 2: schedule ----------

  pickLocation(location: string): void {
    this.form.controls.location.setValue(location);
    this.form.controls.booking_time.setValue('');
    void this.loadSlots();
  }

  pickSlot(slot: string): void {
    if (this.isUnavailable(slot)) {
      return;
    }
    this.form.controls.booking_time.setValue(normalizeTime(slot));
    this.form.controls.booking_time.markAsTouched();
  }

  onDateChange(event: Event): void {
    const value = (event as CustomEvent<{ value?: string | string[] | null }>).detail?.value;
    const date = Array.isArray(value) ? value[0] : value;
    if (!date) {
      return;
    }
    const isoDate = date.slice(0, 10);
    this.form.controls.booking_date.setValue(isoDate);
    this.form.controls.booking_time.setValue('');
    this.selectedDate.set(isoDate);
    void this.loadSlots();
  }

  async loadSlots(): Promise<void> {
    const date = this.form.controls.booking_date.value;
    const location = this.form.controls.location.value;
    if (!date || !location) {
      this.takenSlots.set([]);
      return;
    }

    // Another day or branch was picked meanwhile: that request fills the hours.
    const isLatest = () =>
      this.form.controls.booking_date.value === date && this.form.controls.location.value === location;

    this.loadingSlots.set(true);
    try {
      const taken = await this.booking.takenSlots(location, date);
      if (!isLatest()) return;
      this.takenSlots.set(taken);
      const chosen = normalizeTime(this.form.controls.booking_time.value);
      if (chosen && !this.freeSlots().includes(chosen)) {
        this.form.controls.booking_time.setValue('');
      }
    } catch (error) {
      if (isLatest()) await this.showToast(bookingErrorMessage(error), 'danger');
    } finally {
      if (isLatest()) this.loadingSlots.set(false);
    }
  }

  // ---------- step 3: review and book ----------

  async submit(): Promise<void> {
    const badStep = [0, 1, 2].find((index) => !this.stepIsValid(index));
    if (badStep !== undefined) {
      this.touchStep(badStep);
      this.setStep(badStep);
      this.showErrors.set(true);
      await this.showToast('Please complete the highlighted fields.', 'warning');
      return;
    }
    const service = this.bookingService();
    if (!service) {
      await this.showToast('The shop menu has not loaded yet. Please try again in a moment.', 'warning');
      return;
    }

    this.saving.set(true);
    try {
      const repair = await this.booking.createBooking(this.buildDraft(service.id));
      this.booked.set(repair);
      void this.content?.scrollToTop(0);
    } catch (error) {
      await this.showToast(bookingErrorMessage(error), 'danger');
      if (error instanceof BookingError && error.code === 'SLOT_TAKEN') {
        this.form.controls.booking_time.setValue('');
        this.setStep(1);
        await this.loadSlots();
      }
      if (error instanceof BookingError && error.code === 'LIMIT_REACHED') {
        // Another device booked meanwhile: reload so the Book tab locks.
        await this.booking.refreshMyRepairs();
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** Success screen buttons. */
  async finish(target: 'repairs' | 'home' | 'again'): Promise<void> {
    this.resetForm();
    if (target === 'repairs') await this.router.navigateByUrl('/tabs/my-repairs');
    if (target === 'home') await this.router.navigateByUrl('/tabs/dashboard');
    void this.loadSlots();
  }

  goToRepairs(): void {
    void this.router.navigateByUrl('/tabs/my-repairs');
  }

  private applyDefaultDate(): void {
    const date = defaultBookingDate();
    this.form.controls.booking_date.setValue(date);
    this.selectedDate.set(date);
  }

  /** The customer's usual branch (top bar), else the first branch. */
  private startBranch(): string {
    return this.branchPref.branch() || this.config.locations[0] || '';
  }

  private buildDraft(serviceId: string): BookingDraft {
    const value = this.form.getRawValue();
    return {
      service_id: serviceId,
      technician_id: value.technician_id || null,
      device_brand: value.device_brand.trim(),
      device_model: value.device_model.trim(),
      location: value.location,
      booking_date: value.booking_date,
      booking_time: normalizeTime(value.booking_time),
      issues: ISSUE_DEFINITIONS.filter((issue) => value.issues.includes(issue.key)).map(
        (issue) => issue.key,
      ),
      issue_description: value.issue_description.trim(),
    };
  }

  private resetForm(): void {
    this.form.reset({
      device_brand: '',
      device_model: '',
      issues: [],
      issue_description: '',
      location: this.startBranch(),
      booking_date: '',
      booking_time: '',
      technician_id: '',
    });
    this.brandQuery.set('');
    this.modelQuery.set('');
    this.manualDevice.set(false);
    this.showAllDevices.set(false);
    this.applyDefaultDate();
    this.direction.set('forward');
    this.step.set(0);
    this.showErrors.set(false);
    this.booked.set(null);
  }

  private eventValue(event: Event): string {
    const value = (event as CustomEvent<{ value?: string | null }>).detail?.value;
    return value ?? '';
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'warning'): Promise<void> {
    const toast = await this.toast.create({
      message,
      duration: 2800,
      color,
      position: 'top',
    });
    await toast.present();
  }
}