import { TableSort, sortTableRows, checkinPersonName } from '@/app/utils/table-sort';
import { Component, DestroyRef, inject, OnInit, OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DashboardService } from '@/app/services/dashboard.service';
import { HttpResult } from '@/app/types/httpResult';
import { TableCheckinsComponent } from '@/app/components/table-checkins/table-checkins.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { AddMemberComponent } from '@/app/components/add-member/add-member.component';
import { AddBookLoanComponent } from '@/app/components/add-book-loan/add-book-loan.component';
import { Statistics, TodayActivity } from '@/app/interfaces/statistics';
import { SseService } from '@/app/services/sse.service';
import { Subscription, switchMap } from 'rxjs';
import { Checkin } from '@/app/interfaces/checkin';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@/app/services/auth.service';
import { AppComponent } from '@/app/app.component';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardBadgeComponent } from '@/shared/components/badge';
import {
  ActivityGroup,
  isGroupNeeded,
  shortTime,
  TodayActivityLine,
  todayActivityLines,
} from '@/app/utils/today-activities.util';

/** The keys of `days` in the translation files, in the order of `Date.getDay()`. */
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    TableCheckinsComponent,
    TableLoadingComponent,
    AddMemberComponent,
    AddBookLoanComponent,
    ZardButtonComponent,
    ZardBadgeComponent,
    RouterLink,
    TranslateModule,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit, OnDestroy {
  sortByName(): void {
    this.tableSort.toggle();
    this.sortCheckins();
  }

  readonly tableSort = new TableSort();
  readonly shortTime = shortTime;
  auth = inject(AuthService);
  public statistics!: Statistics;
  /** The lines of the activity block, rebuilt when the data or a group changes. */
  public activityLines: TodayActivityLine[] = [];
  /** The groups of the activity block that show one line per activity. */
  public expandedGroups = new Set<ActivityGroup>();
  public todayLabel = '';
  /** `YYYY-MM-DD` of today, for the link to the check-in history. */
  public today = '';
  public showAddMember = false;
  public showAddLoan = false;
  private dashboard = inject(DashboardService);
  private sseService = inject(SseService);
  private translate = inject(TranslateService);
  private app = inject(AppComponent);
  private destroyRef = inject(DestroyRef);
  private checkinSubscription?: Subscription;

  ngOnInit() {
    this.setToday();
    this.translate.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.setToday());
    this.getStatistic();
    if (this.auth.can('checkins.view')) this.subscribeToRealTimeCheckins();
  }

  ngOnDestroy() {
    // Clean up SSE connection and subscription
    if (this.checkinSubscription) {
      this.checkinSubscription.unsubscribe();
    }
    this.sseService.disconnect('checkins');
  }

  getStatistic() {
    this.dashboard.getStatistic().subscribe((result: HttpResult<Statistics>) => {
      if (result.success) {
        // An answer without the home page fields (older API) still renders: each part is empty.
        this.statistics = {
          ...result.data,
          checkins: result.data.checkins ?? [],
          visitsToday: result.data.visitsToday ?? 0,
          inRoom: result.data.inRoom ?? 0,
          overdueLoans: result.data.overdueLoans ?? { count: 0, oldestDaysLate: null },
          cardsToPrint: result.data.cardsToPrint ?? 0,
          profilesToComplete: result.data.profilesToComplete ?? 0,
          todayActivities: result.data.todayActivities ?? [],
        };
        // Sort check-ins by checkInTime descending (newest first)
        this.sortCheckins();
        this.buildActivityLines();
      }
    });
  }

  subscribeToRealTimeCheckins() {
    this.checkinSubscription = this.sseService.connectToCheckins().subscribe({
      next: (newCheckin: Checkin) => {
        if (!this.statistics) return;
        if (newCheckin.id && this.statistics.checkins.some(c => c.id === newCheckin.id)) return;
        // Add new check-in to the beginning of the array
        this.statistics.checkins.unshift(newCheckin);
        this.statistics.visitsToday += 1;
        const activity = this.statistics.todayActivities.find(a => a.id === newCheckin.activityId);
        if (activity) {
          activity.checkinCount += 1;
          this.buildActivityLines();
        }
        // Sort to ensure proper ordering
        this.sortCheckins();
      },
      error: error => {
        console.error('[Home] Error receiving real-time check-in:', error);
      },
    });
  }

  private sortCheckins() {
    if (this.statistics) {
      this.statistics.checkins = sortTableRows(
        this.statistics.checkins,
        this.tableSort,
        checkinPersonName,
      );
    }
  }

  /**
   * Get the count of members currently in the room
   * (check-ins without checkout time or with checkout time in the future)
   */
  get membersInRoom(): number {
    if (!this.statistics || !this.statistics.checkins) {
      return 0;
    }

    const now = new Date().getTime();
    return this.statistics.checkins.filter(checkin => {
      if (!checkin.checkOutTime) {
        return true; // No checkout time means still in the room
      }
      const checkOutTime = new Date(checkin.checkOutTime).getTime();
      return checkOutTime > now; // Checkout time in the future
    }).length;
  }

  // --- Header band ----------------------------------------------------------------------------

  /**
   * The date of the title in the current language, e.g. "Thursday 10 December". The names come
   * from the translation files: browsers have no Malagasy date format.
   */
  private setToday(): void {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    this.today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const weekday = WEEKDAYS[now.getDay()];
    this.translate
      .get([`days.${weekday}`, 'home.months'])
      .pipe(
        switchMap(names =>
          this.translate.get('home.date', {
            weekday: names[`days.${weekday}`],
            day: now.getDate(),
            month: (names['home.months'] as string[])?.[now.getMonth()] ?? '',
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((label: string) => (this.todayLabel = label));
  }

  /** The key of a text with one or several items. */
  plural(key: string, count: number): string {
    return `${key}.${count === 1 ? 'one' : 'other'}`;
  }

  openAddMember(): void {
    this.showAddMember = true;
  }

  onMemberAdded(success: boolean): void {
    if (!success) return;
    this.showAddMember = false;
    this.getStatistic();
  }

  showToast(message: string): void {
    this.app.showToast(message);
  }

  openAddLoan(): void {
    this.showAddLoan = true;
  }

  onLoanAdded(): void {
    this.showAddLoan = false;
    this.app.showToast(this.translate.instant('books.saved'));
    this.getStatistic();
  }

  // --- Attention cards ------------------------------------------------------------------------

  get showOverdueCard(): boolean {
    return this.auth.can('books.view');
  }

  /** The Cards to print tab of the member list needs `members.cards`. */
  get showPrintCard(): boolean {
    return this.auth.can('members.view') && this.auth.can('members.cards');
  }

  get showCompleteCard(): boolean {
    return this.auth.can('members.view');
  }

  get showAttention(): boolean {
    return this.showOverdueCard || this.showPrintCard || this.showCompleteCard;
  }

  // --- Today's activities ---------------------------------------------------------------------

  get todayActivities(): TodayActivity[] {
    return this.statistics?.todayActivities ?? [];
  }

  /** "Show all N" shows while a group is folded. */
  get hasFoldedGroup(): boolean {
    return (['ended', 'later'] as ActivityGroup[]).some(
      group => isGroupNeeded(this.todayActivities, group) && !this.expandedGroups.has(group),
    );
  }

  toggleGroup(group: ActivityGroup): void {
    if (this.expandedGroups.has(group)) this.expandedGroups.delete(group);
    else this.expandedGroups.add(group);
    this.buildActivityLines();
  }

  showAllActivities(): void {
    this.expandedGroups = new Set<ActivityGroup>(['ended', 'later']);
    this.buildActivityLines();
  }

  private buildActivityLines(): void {
    this.activityLines = todayActivityLines(this.todayActivities, this.expandedGroups);
  }

  trackLine(line: TodayActivityLine): string {
    return line.kind === 'group' ? `group-${line.group}` : `activity-${line.activity.id}`;
  }
}
