import { ZardButtonComponent } from '@/shared/components/button';
import {
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  Output,
  HostListener,
  OnChanges,
  OnInit,
  OnDestroy,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScannerComponent } from '../scanner/scanner.component';
import { ModalAlertComponent } from '../modal-alert/modal-alert.component';
import { CheckinService } from '@/app/services/checkin.service';
import { HttpResult } from '@/app/types/httpResult';
import { ActivityService } from '@/app/services/activity.service';
import { Activity } from '@/app/interfaces/activity';
import { ToastService } from '@/app/services/toast.service';
import { NgxSpinnerModule } from 'ngx-spinner';
import { Checkin, CheckinRequest } from '@/app/interfaces/checkin';
import { ActivityEvent, SseService } from '@/app/services/sse.service';
import { Subscription } from 'rxjs';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ScheduleSlot } from '@/app/interfaces/checkin-schedule';
import { halfDayEnd, zoneHourMinute, zoneTimeOfDay } from '@/app/utils/checkin-schedule.util';
import { isChristmasSeason, isChristmasTime } from '@/app/utils/christmas.util';
import { PetalsComponent } from '../christmas/petals.component';
import { StarComponent } from '../christmas/star.component';
import { StarBurstComponent } from '../christmas/star-burst.component';
import { SantaBeanieComponent } from '../christmas/santa-beanie.component';
import { VisitorBadgeIconComponent } from '../visitor-badge-icon/visitor-badge-icon.component';
import { VisitorIconComponent } from '../visitor-icon/visitor-icon.component';

/** The message of the API when a check-in names an inactive activity (#204). */
export const INACTIVE_ACTIVITY_MESSAGE = 'This activity is inactive';
/** The message of the API when a visitor badge is scanned on an activity without visitors. */
export const ACTIVITY_REFUSES_VISITORS_MESSAGE = 'This activity does not accept visitors';
/** The message of the API when a deactivated visitor badge is scanned (#138). */
export const INACTIVE_VISITOR_BADGE_MESSAGE = 'This visitor badge is inactive';
/** The message of the API when a visitor badge was deleted (#138). */
export const UNKNOWN_VISITOR_BADGE_MESSAGE = 'Visitor badge not found';

/** The content of a scanned QR code: a member badge or a visitor badge (#138). */
export type ScannedBadge =
  | { kind: 'member'; registrationNumber: number; signature: string }
  | { kind: 'visitor'; visitorBadgeId: number; signature: string };

/**
 * Reads a scanned QR code. A member badge holds `{ registrationNumber, signature }` (or, on
 * an old card, a URL with `reg=`); a visitor badge holds `{ visitorBadgeId, signature }`.
 * Anything else gives `null`.
 */
export function parseQRData(badgeId: string): ScannedBadge | null {
  try {
    const data = JSON.parse(badgeId);
    if (typeof data?.signature !== 'string' || data.signature.length === 0) return null;
    if (typeof data.visitorBadgeId === 'number') {
      return { kind: 'visitor', visitorBadgeId: data.visitorBadgeId, signature: data.signature };
    }
    if (typeof data.registrationNumber === 'number') {
      return {
        kind: 'member',
        registrationNumber: data.registrationNumber,
        signature: data.signature,
      };
    }
  } catch {
    // Not JSON format - fallback to old URL format for backwards compatibility
    const parsedRegistrationNumber = parseInt(badgeId.split('reg=')[1], 10);
    if (!Number.isNaN(parsedRegistrationNumber)) {
      console.warn('Scanning legacy QR code without signature');
      return { kind: 'member', registrationNumber: parsedRegistrationNumber, signature: '' };
    }
  }
  return null;
}

/** The body of the check-in of a scanned badge: it follows the kind of the badge (#138). */
export function checkinPayload(
  badge: ScannedBadge,
  activityId: number,
  checkOutTime: Date,
  checkInTime = new Date(Date.now()),
): CheckinRequest {
  const common = { activityId, checkInTime, checkOutTime, signature: badge.signature };
  return badge.kind === 'visitor'
    ? { ...common, visitorBadgeId: badge.visitorBadgeId }
    : { ...common, registrationNumber: badge.registrationNumber };
}

/**
 * A page of the carousel of step 1 holds this number of activities (#207). The page
 * requests them from the server one page at a time.
 */
export const ACTIVITIES_PER_PAGE = 10;

interface ActivityToDisplay {
  id: number;
  name: string;
  icon: string;
}

@Component({
  selector: 'app-stepper',
  standalone: true,
  imports: [
    ZardButtonComponent,
    CommonModule,
    ScannerComponent,
    NgxSpinnerModule,
    TranslateModule,
    ModalAlertComponent,
    PetalsComponent,
    StarComponent,
    StarBurstComponent,
    SantaBeanieComponent,
    VisitorBadgeIconComponent,
    VisitorIconComponent,
  ],
  templateUrl: './stepper.component.html',
  styleUrls: ['./stepper.component.css'],
})
export class StepperComponent implements OnInit, OnChanges, OnDestroy {
  @Output() emiterToast = new EventEmitter<string>();
  /**
   * The check-in slot open now. The leaving time cannot be after the end of the last slot of
   * its half-day (morning or afternoon), which is also the proposed leaving time.
   */
  @Input() slot: ScheduleSlot | null = null;
  /** The check-in slots of today, to find the last slot of the half-day of `slot`. */
  @Input() daySlots: ScheduleSlot[] = [];
  /**
   * The time zone of the app. The current hour and the leaving time are in this zone, not in
   * the device zone. Without it, the device clock is used.
   */
  @Input() timeZone: string | null = null;

  icon = '🔎';

  /** True from 1 December to 6 January: the check-in shows its Christmas easter eggs (#201). */
  christmas = false;
  /** The activity tile that carries the star, chosen at random when the activities load. */
  starActivityId: number | null = null;

  /** True when the chosen leaving time is 12:25, the Christmas secret. */
  get christmasTime(): boolean {
    return this.christmas && isChristmasTime(this.selectedTime.hour, this.selectedTime.minute);
  }

  /** Reads the season again, in the time zone of the app. */
  refreshChristmas(now = new Date()) {
    this.christmas = isChristmasSeason(now, this.timeZone);
  }

  private pickStarActivity() {
    const ids = this.activities.map(activity => activity.id).filter(id => id != null);
    if (this.starActivityId !== null && ids.includes(this.starActivityId)) return;
    this.starActivityId = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
  }

  loading = false;
  currentStep = 1;
  selectedActivities: Activity[] = [];
  showMinutePicker = false;
  showHourPicker = false;
  scannedBadgeId: string | null = null;
  isSubmittingCheckin = false;
  hourSelected = false;
  minuteSelected = false;

  showErrorModal = false;
  errorTitle = '';
  errorMessage = '';
  /** The text of the button of the error modal; empty gives the default "OK". */
  errorConfirmText = '';

  /**
   * Step 4 of a visitor badge (#138): the label of the badge, the activity and the leaving
   * time. `null` for a member badge.
   */
  welcomeVisitor: { label: string; activity: string; leaving: string } | null = null;

  checkinService = inject(CheckinService);
  activityService = inject(ActivityService);
  private toastService = inject(ToastService);
  private sseService = inject(SseService);
  private translate = inject(TranslateService);

  private activitySubscription?: Subscription;

  /**
   * The pages of step 1, in the order of the server (#207). A page is `null` until the
   * server gives it. Without a carousel, the only page holds every activity.
   */
  pages: (Activity[] | null)[] = [];
  /** The page of the carousel that the screen shows. */
  pageIndex = 0;
  /** The number of activities of today on the server. */
  total = 0;
  /** A new load of the activities gets a new number: late answers of an old load are left. */
  private activityLoad = 0;
  private requestedPages = new Set<number>();
  @ViewChild('carousel') private carouselElement?: ElementRef<HTMLElement>;

  /** The activities that the page has from the server. */
  get activities(): Activity[] {
    return this.pages.flatMap(page => page ?? []);
  }

  /** Step 1 is a carousel only when the server has more activities than one page holds. */
  get carousel(): boolean {
    return this.total > ACTIVITIES_PER_PAGE;
  }

  /** A page keeps its element when the server gives its activities: the scroll does not move. */
  trackPage(index: number): number {
    return index;
  }

  /** One item for each activity of a page that the server did not give yet. */
  skeletonTiles(index: number): undefined[] {
    const count = Math.min(ACTIVITIES_PER_PAGE, this.total - index * ACTIVITIES_PER_PAGE);
    return Array.from({ length: Math.max(0, count) });
  }

  /** Requests a page of the carousel, once. */
  private loadPage(index: number) {
    if (index < 0 || index >= this.pages.length) return;
    if (this.pages[index] || this.requestedPages.has(index)) return;
    this.requestedPages.add(index);
    const load = this.activityLoad;
    this.activityService
      .getTodayActivities(index * ACTIVITIES_PER_PAGE, ACTIVITIES_PER_PAGE)
      .subscribe((result: HttpResult<Activity[]>) => {
        if (load !== this.activityLoad) return;
        this.requestedPages.delete(index);
        if (!result.success) return;
        this.pages = this.pages.map((page, at) => (at === index ? result.data : page));
      });
  }

  /** Shows a page: requests it, and the next one so that a swipe finds it ready. */
  private showPage(index: number) {
    this.pageIndex = index;
    this.loadPage(index);
    this.loadPage(index + 1);
  }

  /** Follows a swipe: the page is the one that the carousel stopped on. */
  onCarouselScroll() {
    const element = this.carouselElement?.nativeElement;
    if (!element?.clientWidth) return;
    const index = Math.round(element.scrollLeft / element.clientWidth);
    if (index !== this.pageIndex) this.showPage(index);
  }

  /** Moves the carousel to a page. */
  goToPage(index: number) {
    const element = this.carouselElement?.nativeElement;
    if (!element || index < 0 || index >= this.pages.length) return;
    this.showPage(index);
    element.scrollTo({ left: index * element.clientWidth, behavior: 'smooth' });
  }
  finalActivities: ActivityToDisplay[] = [];

  selectedTime = { hour: 18, minute: 0 };

  dateToday = new Date();
  currentHour = new Date(Date.now()).getHours();
  currentTime = new Date(Date.now()).getMinutes();

  /** Reads the current hour and minute in the time zone of the app. */
  refreshNow(now = new Date()) {
    const { hour, minute } = this.timeZone
      ? zoneHourMinute(now, this.timeZone)
      : { hour: now.getHours(), minute: now.getMinutes() };
    this.currentHour = hour;
    this.currentTime = minute;
  }

  hours: number[] | undefined;
  minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  /**
   * The end of the last slot of the half-day of the open slot, as hour and minute, or `null`
   * without a slot.
   */
  get slotEnd(): { hour: number; minute: number } | null {
    if (!this.slot) return null;
    const [hour, minute] = halfDayEnd(this.daySlots, this.slot).split(':').map(Number);
    return { hour, minute };
  }

  /** True when the time is now or before now. */
  private isPast(hour: number, minute: number): boolean {
    return hour * 60 + minute <= this.currentHour * 60 + this.currentTime;
  }

  get availableMinutes(): number[] {
    const end = this.slotEnd;
    const hour = this.selectedTime.hour;
    // No minute before now, and none after the end of the half-day.
    return this.minutes.filter(
      minute => !this.isPast(hour, minute) && (!end || hour !== end.hour || minute <= end.minute),
    );
  }

  private coerceClosingMinutes() {
    const available = this.availableMinutes;
    const minute = this.selectedTime.minute;
    if (available.includes(minute)) return;
    if (available.length === 0) {
      this.selectedTime.minute = this.slotEnd?.minute ?? 0;
      return;
    }
    // Take the nearest minute that is still possible.
    this.selectedTime.minute =
      minute < available[0] ? available[0] : available[available.length - 1];
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['timeZone']) {
      this.refreshNow();
      this.refreshChristmas();
    }
    // A new time zone can change the day: choose the activities of the day again.
    if (changes['timeZone'] && !changes['timeZone'].firstChange) this.getActivities();
    if (changes['slot'] || changes['daySlots'] || changes['timeZone']) this.setTimeInput();
  }

  ngOnInit() {
    this.refreshNow();
    this.refreshChristmas();
    this.setTimeInput();
    this.getActivities();
    this.subscribeToRealTimeActivities();
  }

  ngOnDestroy(): void {
    if (this.activitySubscription) {
      this.activitySubscription.unsubscribe();
    }
    this.sseService.disconnect('activities');
  }

  subscribeToRealTimeActivities() {
    this.activitySubscription = this.sseService.connectToActivities().subscribe({
      next: ({ type, activity }: ActivityEvent) => {
        console.log(`[Stepper] Real-time ${type} received:`, activity);

        if (type === 'activity-updated') {
          this.onActivityUpdated(activity);
          return;
        }
        // The server filters and sorts the activities: ask it for the list again.
        if (this.activities.some(a => a.id === activity.id)) return;
        this.getActivities(true);
      },
      error: error => {
        console.error('[Stepper] Error receiving real-time activity:', error);
      },
    });
  }

  /**
   * An activity changed in the admin (#204). A deactivated one leaves the screen at once; an
   * active one can be new for today, or have a new name or emoji. The server filters and
   * sorts the list, so the page asks it for the list again in both cases.
   */
  onActivityUpdated(activity: Activity) {
    if (activity.isActive === false) {
      const listed = this.activities.some(a => a.id === activity.id);
      const chosen = this.isActivitySelected(activity);
      if (!listed && !chosen) return;
      this.removeActivity(activity.id);
      // A member who chose it before the scan starts again on the list of activities.
      if (chosen && !this.isSubmittingCheckin && this.currentStep > 1 && this.currentStep < 4) {
        this.showInactiveActivityError();
        this.reset();
      }
    }
    this.getActivities(true);
  }

  /** Takes an activity off the screen and off the selection, before the server answers. */
  private removeActivity(id: number | undefined) {
    if (id == null) return;
    const listed = this.activities.some(a => a.id === id);
    this.pages = this.pages.map(page => page && page.filter(a => a.id !== id));
    if (listed) this.total = Math.max(0, this.total - 1);
    this.selectedActivities = this.selectedActivities.filter(a => a.id !== id);
  }

  private showInactiveActivityError() {
    this.errorTitle = this.translate.instant('activityStatus.inactiveCheckinTitle');
    this.errorMessage = this.translate.instant('activityStatus.inactiveCheckinMessage');
    this.showErrorModal = true;
  }

  /**
   * Gets the first page of the activities of today, and the number of activities. `quiet`
   * keeps the page on the screen during the request: a new activity arrived.
   */
  getActivities(quiet = false) {
    if (!quiet) this.loading = true;
    const load = ++this.activityLoad;
    this.requestedPages.clear();

    this.activityService
      .getTodayActivities(0, ACTIVITIES_PER_PAGE)
      .subscribe((result: HttpResult<Activity[]>) => {
        if (load !== this.activityLoad) return;
        if (result.success) {
          this.total = result.pagination?.total ?? result.data.length;
          const count = Math.max(1, Math.ceil(this.total / ACTIVITIES_PER_PAGE));
          this.pages = Array.from({ length: count }, (_, index) =>
            index === 0 ? result.data : null,
          );
          this.pickStarActivity();
          this.loading = false;
          this.showPage(Math.min(this.pageIndex, count - 1));
        } else {
          this.toastService.showToast(result.message || 'Failed to get activties');
        }
      });
  }

  setTimeInput() {
    // The leaving time is between now and the end of the half-day (or the end of the day).
    const end = this.slotEnd;
    const lastHour = Math.max(end?.hour ?? 23, this.currentHour);
    // From hh:55, no minute of the current hour is after now.
    const firstHour = Math.min(
      this.currentTime >= 55 ? this.currentHour + 1 : this.currentHour,
      lastHour,
    );
    this.hours = Array.from({ length: lastHour - firstHour + 1 }, (_, index) => firstHour + index);

    // With an open slot, propose the end of the half-day: most members stay until then (#192).
    // Without a slot, propose 5 minutes from now, rounded up to the next 5 minutes; after
    // 23:55 the proposal stays at 23:55: the leaving time is today.
    const proposal = end
      ? end.hour * 60 + end.minute
      : Math.min(Math.ceil((this.currentHour * 60 + this.currentTime + 5) / 5) * 5, 23 * 60 + 55);
    this.selectedTime.hour = Math.floor(proposal / 60);
    this.selectedTime.minute = proposal % 60;
    this.coerceClosingMinutes();
  }

  /** Reads the time again. Replaces a leaving time that is not after now. */
  refreshLeavingTime(now = new Date()): boolean {
    this.refreshNow(now);
    const chosen = { ...this.selectedTime };
    const wasPast = this.isPast(chosen.hour, chosen.minute);
    this.setTimeInput();
    if (!wasPast) {
      this.selectedTime = chosen;
      this.coerceClosingMinutes();
      return false;
    }
    return this.selectedTime.hour !== chosen.hour || this.selectedTime.minute !== chosen.minute;
  }

  /** The instant of the chosen leaving time, today, in the time zone of the app. */
  leavingTime(now = new Date()): Date {
    if (this.timeZone) {
      return zoneTimeOfDay(now, this.selectedTime.hour, this.selectedTime.minute, this.timeZone);
    }
    const date = new Date(now);
    date.setHours(this.selectedTime.hour, this.selectedTime.minute, 0, 0);
    return date;
  }

  toggleActivity(activity: Activity) {
    const index = this.selectedActivities.findIndex(a => a.id === activity.id);

    if (index > -1) {
      // Activity is already selected, deselect it
      this.selectedActivities.splice(index, 1);
    } else {
      // Clear previous selection and select the new activity
      this.selectedActivities = [];
      this.selectedActivities.push(activity);
      setTimeout(() => {
        // The activity can be deactivated during the delay (#204).
        if (this.currentStep === 1 && this.isActivitySelected(activity)) this.nextStep();
      }, 500);
    }
  }

  isActivitySelected(activity: Activity): boolean {
    return this.selectedActivities.some(a => a.id === activity.id);
  }

  nextStep() {
    if (this.currentStep === 1) {
      // Propose a leaving time from the time now, not from the time the kiosk opened.
      this.refreshNow();
      this.setTimeInput();
      this.hourSelected = false;
      this.minuteSelected = false;
    } else if (this.currentStep === 2) {
      // The kiosk can stay on this step for a long time: do not continue with a past time.
      if (this.refreshLeavingTime()) return;
    }
    if (this.currentStep <= 4) {
      this.currentStep++;
    }
  }

  previousStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
      if (this.currentStep === 2) this.refreshLeavingTime();
      // Step 1 is drawn again, on its first page.
      if (this.currentStep === 1) this.pageIndex = 0;
    }
  }

  reset() {
    this.currentStep = 1;
    this.pageIndex = 0;
    this.refreshChristmas();
    this.selectedActivities = [];
    this.refreshNow();
    this.selectedTime = { hour: this.currentHour, minute: 0 };
    this.showMinutePicker = false;
    this.showHourPicker = false;
    this.scannedBadgeId = null;
    this.welcomeVisitor = null;
    this.isSubmittingCheckin = false;
    this.hourSelected = false;
    this.minuteSelected = false;
    this.setTimeInput();
  }

  selectMinute(minute: number) {
    this.selectedTime.minute = minute;
    this.coerceClosingMinutes();
    this.showMinutePicker = false;
    this.minuteSelected = true;
  }

  selectHour(hour: number) {
    this.selectedTime.hour = hour;
    this.coerceClosingMinutes();
    this.showHourPicker = false;
    this.hourSelected = true;
  }

  toggleMinutePicker() {
    this.showMinutePicker = !this.showMinutePicker;
    this.showHourPicker = false;
    // Mark hour as selected when user clicks on minute picker
    if (this.showMinutePicker) {
      this.hourSelected = true;
      this.refreshLeavingTime();
    }
  }

  toggleHourPicker() {
    this.showHourPicker = !this.showHourPicker;
    this.showMinutePicker = false;
    if (this.showHourPicker) this.refreshLeavingTime();
  }
  badgeScanned(badgeId: string) {
    if (this.isSubmittingCheckin || this.scannedBadgeId) {
      return;
    }

    const selectedActivity = this.selectedActivities[0];
    if (!selectedActivity?.id) {
      this.toastService.showToast('Please select an activity before scanning.');
      return;
    }

    const parsed = parseQRData(badgeId);
    if (parsed === null) {
      this.errorTitle = 'Invalid QR Code';
      this.errorMessage = 'The scanned QR code is not a valid member badge.';
      this.showErrorModal = true;
      this.reset();
      return;
    }

    this.isSubmittingCheckin = true;
    this.scannedBadgeId = badgeId;

    // The leaving time is chosen in the time zone of the app. It must be after now.
    this.refreshLeavingTime();
    const date = this.leavingTime();

    const payload = checkinPayload(parsed, selectedActivity.id, date);

    this.checkinService.createCheckin(payload).subscribe(
      (result: HttpResult<Checkin>) => {
        this.isSubmittingCheckin = false;
        if (result.success) {
          this.welcomeVisitor =
            parsed.kind === 'visitor'
              ? {
                  label: result.data?.VisitorBadge?.label ?? '',
                  activity: selectedActivity.name,
                  leaving: this.formatLeavingTime(),
                }
              : null;
          this.nextStep();
          setTimeout(() => {
            this.reset();
          }, 2000);
        } else {
          this.toastService.showToast(result.message || 'Check-in failed');
          this.reset();
        }
      },
      error => {
        this.isSubmittingCheckin = false;
        console.error('Checkin error:', error);
        // Extract the actual error message from the backend response object
        // Angular wraps the response in HttpErrorResponse, where proper backend 400 errors
        // usually put the payload in `error.error`
        const errorMsg = error.error?.message || error.message || 'Check-in failed';

        if (error.status === 409 && errorMsg === INACTIVE_ACTIVITY_MESSAGE) {
          // The activity was deactivated after the list was loaded (#204).
          this.showInactiveActivityError();
          this.reset();
          this.removeActivity(selectedActivity.id);
          this.getActivities(true);
          return;
        } else if (
          errorMsg === 'Already scanned for this half day' ||
          errorMsg.includes('Already scanned')
        ) {
          this.errorTitle = 'Scan Limit Reached';
          this.errorMessage = 'You have already scanned for this half day.';
          this.showErrorModal = true;
        } else if (error.status === 409 && errorMsg === ACTIVITY_REFUSES_VISITORS_MESSAGE) {
          // A visitor badge on an activity without visitors: back to the activities (#138).
          this.showError(
            'visitors.kiosk.refusedTitle',
            'visitors.kiosk.refusedMessage',
            'visitors.kiosk.backToActivities',
          );
        } else if (error.status === 409 && errorMsg === INACTIVE_VISITOR_BADGE_MESSAGE) {
          this.showError('visitors.kiosk.inactiveTitle', 'visitors.kiosk.inactiveMessage');
        } else if (
          errorMsg === 'Invalid QR code signature' ||
          errorMsg === UNKNOWN_VISITOR_BADGE_MESSAGE
        ) {
          this.errorTitle = 'Invalid QR Code';
          this.errorMessage = 'The scanned QR code is not a valid member badge.';
          this.showErrorModal = true;
        } else {
          // For other errors (like time restrictions), show toast with the specific message
          this.toastService.showToast(errorMsg);
        }

        this.reset();
      },
    );
  }

  finishCheckIn() {
    // Reset or navigate as needed
    this.reset();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.time-picker')) {
      this.showHourPicker = false;
      this.showMinutePicker = false;
    }
  }

  closeErrorModal() {
    this.showErrorModal = false;
    this.errorTitle = '';
    this.errorMessage = '';
    this.errorConfirmText = '';
  }

  /** Opens the error modal with translated texts. */
  private showError(title: string, message: string, confirm = '') {
    this.errorTitle = this.translate.instant(title);
    this.errorMessage = this.translate.instant(message);
    this.errorConfirmText = confirm ? this.translate.instant(confirm) : '';
    this.showErrorModal = true;
  }

  /** The chosen leaving time, as `HH:mm`. */
  formatLeavingTime(): string {
    const pad = (value: number) => value.toString().padStart(2, '0');
    return `${pad(this.selectedTime.hour)}:${pad(this.selectedTime.minute)}`;
  }
}
