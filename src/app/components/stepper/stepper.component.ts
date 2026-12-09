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
import { Activity, DayOfWeek } from '@/app/interfaces/activity';
import { ToastService } from '@/app/services/toast.service';
import { NgxSpinnerModule } from 'ngx-spinner';
import { Checkin } from '@/app/interfaces/checkin';
import { SseService } from '@/app/services/sse.service';
import { Subscription } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';
import { ScheduleSlot } from '@/app/interfaces/checkin-schedule';
import {
  halfDayEnd,
  zoneDate,
  zoneHourMinute,
  zoneTimeOfDay,
} from '@/app/utils/checkin-schedule.util';
import { isChristmasSeason, isChristmasTime } from '@/app/utils/christmas.util';
import { PetalsComponent } from '../christmas/petals.component';
import { StarComponent } from '../christmas/star.component';
import { StarBurstComponent } from '../christmas/star-burst.component';
import { SantaBeanieComponent } from '../christmas/santa-beanie.component';

/** The check-in page gets this number of activities: more than a centre has (#206). */
export const ACTIVITY_LIMIT = 50;

/** A page of the carousel of step 1 holds this number of activities (#207). */
export const ACTIVITIES_PER_PAGE = 10;

/** An activity is fresh during this number of days. Its freshness goes from 1 to 0. */
export const FRESHNESS_DAYS = 30;

/** The part of freshness in the score of an activity. The other part is its check-ins. */
export const FRESHNESS_WEIGHT = 0.5;

/**
 * The order of the activities of step 1 (#207).
 *
 * First the activities of today only (a day of the week or dates), newest first: they are
 * the reason for many visits of the day. Then the activities of every day, best score
 * first. The score is a weighted sum of two numbers between 0 and 1:
 *
 * - freshness: 1 on the day of creation, 0 after `FRESHNESS_DAYS` days;
 * - check-ins: the number of check-ins, divided by the highest number in the list.
 *
 * So a new activity is near the top although it has no check-in, and goes down in a month
 * if members do not choose it.
 */
export function sortActivities(activities: Activity[], now = new Date()): Activity[] {
  const created = (activity: Activity) =>
    activity.createdAt ? new Date(activity.createdAt).getTime() : 0;
  const isEveryday = (activity: Activity) => activity.dayOfWeek === 'everyday';
  const mostCheckins = Math.max(0, ...activities.filter(isEveryday).map(a => a.checkinCount ?? 0));
  const score = (activity: Activity) => {
    const days = (now.getTime() - created(activity)) / (24 * 60 * 60 * 1000);
    const freshness = Math.min(1, Math.max(0, 1 - days / FRESHNESS_DAYS));
    const checkins = mostCheckins ? (activity.checkinCount ?? 0) / mostCheckins : 0;
    return FRESHNESS_WEIGHT * freshness + (1 - FRESHNESS_WEIGHT) * checkins;
  };
  return [...activities].sort((a, b) => {
    if (isEveryday(a) !== isEveryday(b)) return isEveryday(a) ? 1 : -1;
    if (!isEveryday(a)) return created(b) - created(a);
    return score(b) - score(a) || created(b) - created(a);
  });
}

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

  checkinService = inject(CheckinService);
  activityService = inject(ActivityService);
  private toastService = inject(ToastService);
  private sseService = inject(SseService);

  private activitySubscription?: Subscription;

  /** Every activity that the page shows, in the order of `sortActivities`. */
  activities: Activity[] = [];
  /** The activities in pages of `ACTIVITIES_PER_PAGE`: the pages of the carousel (#207). */
  pages: Activity[][] = [];
  /** The page of the carousel that the screen shows. */
  pageIndex = 0;
  /** The number of activities on the server, with the ones that are not for today. */
  total = 0;
  @ViewChild('carousel') private carouselElement?: ElementRef<HTMLElement>;

  /** Step 1 is a carousel only when the server has more activities than one page holds. */
  get carousel(): boolean {
    return this.total > ACTIVITIES_PER_PAGE;
  }

  /** Sorts the activities and cuts them into pages. */
  private setActivities(activities: Activity[]) {
    this.activities = sortActivities(activities);
    this.pages = [];
    for (let start = 0; start < this.activities.length; start += ACTIVITIES_PER_PAGE) {
      this.pages.push(this.activities.slice(start, start + ACTIVITIES_PER_PAGE));
    }
    this.pageIndex = Math.min(this.pageIndex, Math.max(0, this.pages.length - 1));
  }

  /** Follows a swipe: the page is the one that the carousel stopped on. */
  onCarouselScroll() {
    const element = this.carouselElement?.nativeElement;
    if (!element?.clientWidth) return;
    this.pageIndex = Math.round(element.scrollLeft / element.clientWidth);
  }

  /** Moves the carousel to a page. */
  goToPage(index: number) {
    const element = this.carouselElement?.nativeElement;
    if (!element || index < 0 || index >= this.pages.length) return;
    this.pageIndex = index;
    element.scrollTo({ left: index * element.clientWidth, behavior: 'smooth' });
  }
  finalActivities: ActivityToDisplay[] = [];

  selectedTime = { hour: 18, minute: 0 };

  weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  /**
   * The day of the week and the `YYYY-MM-DD` date of today in the time zone of the app.
   * Without a time zone, the device clock is used.
   */
  today(now = new Date()): { day: string; date: string } {
    if (this.timeZone) return zoneDate(now, this.timeZone);
    const pad = (value: number) => String(value).padStart(2, '0');
    return {
      day: this.weekday[now.getDay()],
      date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    };
  }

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
      next: (newActivity: Activity) => {
        console.log('[Stepper] Real-time activity received:', newActivity);

        // Check if activity already exists in the list
        const activityExists = this.activities.some(a => a.id === newActivity.id);

        if (activityExists) {
          console.log('[Stepper] Activity already exists, skipping:', newActivity.id);
          return;
        }

        // The server has one more activity, for today or not.
        this.total++;

        // Handle 'everyday' activities separately - add them directly
        if (newActivity.dayOfWeek === 'everyday') {
          this.setActivities([...this.activities, newActivity]);
          console.log('[Stepper] Added everyday activity:', newActivity);
          return;
        }

        // Filter other activities by current day
        const filteredActivities = this.filterActivitiesByCurrentDay([newActivity]);

        // Only add if the filter returned the activity
        if (filteredActivities.length > 0) {
          this.setActivities([...this.activities, ...filteredActivities]);
          console.log('[Stepper] Updated activities list:', this.activities);
        } else {
          console.log('[Stepper] Activity filtered out for today:', newActivity);
        }
      },
      error: error => {
        console.error('[Stepper] Error receiving real-time activity:', error);
      },
    });
  }

  getActivities() {
    this.loading = true;

    this.activityService
      .getAllActivity(0, ACTIVITY_LIMIT)
      .subscribe((result: HttpResult<Activity[]>) => {
        if (result.success) {
          // Separate everyday activities
          const everydayActivities = result.data.filter(
            activity => activity.dayOfWeek === 'everyday',
          );

          // Filter activities for today (excluding everyday ones)
          const todayActivities = this.filterActivitiesByCurrentDay(
            result.data.filter(activity => activity.dayOfWeek !== 'everyday'),
          );

          this.total = result.pagination?.total ?? result.data.length;

          // Combine both lists
          this.setActivities([...everydayActivities, ...todayActivities]);
          this.pickStarActivity();

          this.loading = false;
        } else {
          this.toastService.showToast(result.message || 'Failed to get activties');
        }
      });
  }

  /** The activities of today, in the time zone of the app. */
  filterActivitiesByCurrentDay(activities: Activity[], now = new Date()): Activity[] {
    const { day, date } = this.today(now);
    return activities.filter(activity => {
      if (activity.isPeriodic) return activity.dayOfWeek === (day as DayOfWeek);
      if (!activity.startDate || !activity.endDate) return false;
      // The API gives `YYYY-MM-DD` dates, which compare in the same order as texts.
      return date >= activity.startDate.slice(0, 10) && date <= activity.endDate.slice(0, 10);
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
        this.nextStep();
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
  private parseQRData(badgeId: string): { registrationNumber: number; signature: string } | null {
    try {
      const data = JSON.parse(badgeId);
      if (
        typeof data.registrationNumber === 'number' &&
        typeof data.signature === 'string' &&
        data.signature.length > 0
      ) {
        return { registrationNumber: data.registrationNumber, signature: data.signature };
      }
    } catch {
      // Not JSON format - fallback to old URL format for backwards compatibility
      const parsedRegistrationNumber = parseInt(badgeId.split('reg=')[1], 10);
      if (!Number.isNaN(parsedRegistrationNumber)) {
        console.warn('Scanning legacy QR code without signature');
        return { registrationNumber: parsedRegistrationNumber, signature: '' };
      }
    }
    return null;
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

    const parsed = this.parseQRData(badgeId);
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

    const payload = {
      activityId: selectedActivity.id,
      checkInTime: new Date(Date.now()),
      checkOutTime: date,
      registrationNumber: parsed.registrationNumber,
      signature: parsed.signature,
    };

    this.checkinService.createCheckin(payload).subscribe(
      (result: HttpResult<Checkin>) => {
        this.isSubmittingCheckin = false;
        if (result.success) {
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

        if (
          errorMsg === 'Already scanned for this half day' ||
          errorMsg.includes('Already scanned')
        ) {
          this.errorTitle = 'Scan Limit Reached';
          this.errorMessage = 'You have already scanned for this half day.';
          this.showErrorModal = true;
        } else if (errorMsg === 'Invalid QR code signature') {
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
  }
}
