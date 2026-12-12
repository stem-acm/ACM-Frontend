import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { StepperComponent } from '@/app/components/stepper/stepper.component';
import { CheckinSchedule, ScheduleSlot } from '@/app/interfaces/checkin-schedule';
import { CheckinScheduleService } from '@/app/services/checkin-schedule.service';
import { SseService } from '@/app/services/sse.service';
import {
  formatCountdown,
  HoursGroup,
  openingState,
  scheduleSummary,
} from '@/app/utils/checkin-schedule.util';
import { isChristmasDay, isChristmasSeason } from '@/app/utils/christmas.util';
import { NightSkyComponent } from '@/app/components/christmas/night-sky.component';

/** How often the kiosk reads the schedule again, so that a change in Settings reaches it. */
const SCHEDULE_REFRESH_MS = 60_000;

@Component({
  selector: 'app-checkin',
  standalone: true,
  imports: [StepperComponent, TranslateModule, NightSkyComponent],
  templateUrl: './checkin.component.html',
  styleUrl: './checkin.component.css',
})
export class CheckinComponent implements OnInit, OnDestroy {
  private scheduleService = inject(CheckinScheduleService);
  private translate = inject(TranslateService);
  private sse = inject(SseService);

  state: 'loading' | 'ready' | 'error' = 'loading';
  schedule?: CheckinSchedule;
  /** The time zone of the app: the schedule is read in this zone, not in the device zone. */
  timezone = '';
  isOpen = false;
  /** The slot open now, for the leaving-time choices of the stepper. */
  currentSlot: ScheduleSlot | null = null;
  /** The slots of today, so that the stepper finds the end of the half-day. */
  todaySlots: ScheduleSlot[] = [];
  countdown = '';
  hasNextOpening = false;
  /** The opening hours of the closed screen, one group of days per entry. */
  hours: HoursGroup[] = [];
  /** True from 1 December to 6 January: the page shows its Christmas easter eggs (#201). */
  christmas = false;
  protected readonly garlandEdges = ['top', 'right', 'bottom', 'left'];
  protected readonly bulbs = Array.from({ length: 32 }, (_, index) => index);
  protected readonly snowflakes = Array.from({ length: 40 }, (_, index) => ({
    left: ((index * 37 + 11) % 100) + '%',
    size: 3 + (index % 5),
    duration: 9 + ((index * 7) % 11),
    delay: -((index * 29) % 190) / 10,
    drift: ((index * 31) % 90) - 45,
  }));
  /** True on 24 and 25 December: the closed screen shows a Christmas verse. */
  christmasDay = false;
  private timer?: ReturnType<typeof setInterval>;
  private refreshTimer?: ReturnType<typeof setInterval>;
  private scheduleSubscription?: Subscription;

  ngOnInit() {
    this.loadSchedule();
    this.timer = setInterval(() => this.updateOpeningState(), 1000);
    this.refreshTimer = setInterval(() => this.loadSchedule(), SCHEDULE_REFRESH_MS);
    // A save in Settings reaches the kiosk at once; the minute poll stays as the fallback for
    // when the stream is not connected.
    this.scheduleSubscription = this.sse.connectToSchedule().subscribe(() => this.loadSchedule());
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.scheduleSubscription) this.scheduleSubscription.unsubscribe();
    this.sse.disconnect('schedule');
  }

  loadSchedule() {
    this.scheduleService.getForCheckin().subscribe({
      next: result => {
        this.timezone = result.data.timezone;
        this.schedule = result.data.schedule;
        this.hours = scheduleSummary(result.data.schedule);
        this.state = 'ready';
        this.updateOpeningState();
      },
      error: () => {
        // Keep the last schedule: a short network failure must not close the kiosk.
        if (!this.schedule) this.state = 'error';
      },
    });
  }

  /** "Monday–Friday: 08:00–12:00, 15:00–18:00" or "Saturday: 09:00–16:00". */
  groupLabel(group: HoursGroup): string {
    const from = this.translate.instant(`days.${group.from}`);
    const days =
      group.to === group.from ? from : `${from}–${this.translate.instant(`days.${group.to}`)}`;
    return `${days}: ${group.hours}`;
  }

  updateOpeningState(now = new Date()) {
    this.christmas = isChristmasSeason(now, this.timezone);
    this.christmasDay = isChristmasDay(now, this.timezone);
    if (!this.schedule) return;
    // The schedule is in the time zone of the app, regardless of the device time zone.
    const state = openingState(this.schedule, now, this.timezone);
    this.isOpen = state.open;
    if (state.open) {
      // Keep the same object while the slot does not change: the stepper reacts to a change.
      if (
        this.currentSlot?.start !== state.slot.start ||
        this.currentSlot?.end !== state.slot.end
      ) {
        this.currentSlot = state.slot;
      }
      if (!sameSlots(this.todaySlots, state.slots)) this.todaySlots = state.slots;
      return;
    }
    this.currentSlot = null;
    this.todaySlots = [];
    this.hasNextOpening = state.secondsUntilOpening !== null;
    this.countdown =
      state.secondsUntilOpening === null ? '' : formatCountdown(state.secondsUntilOpening);
  }
}

function sameSlots(a: ScheduleSlot[], b: ScheduleSlot[]): boolean {
  return (
    a.length === b.length &&
    a.every((slot, index) => slot.start === b[index].start && slot.end === b[index].end)
  );
}
