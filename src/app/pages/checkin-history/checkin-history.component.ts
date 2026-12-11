import { TableSort, sortTableRows, checkinPersonName } from '@/app/utils/table-sort';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { CardStatisticSkeletonComponent } from '@/app/components/card-statistic-skeleton/card-statistic-skeleton.component';
import { TableCheckinsComponent } from '@/app/components/table-checkins/table-checkins.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { Checkin } from '@/app/interfaces/checkin';
import { CheckinService } from '@/app/services/checkin.service';
import { HttpResult } from '@/app/types/httpResult';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { debounceTime, distinctUntilChanged, Subscription } from 'rxjs';
import { Subject } from 'rxjs/internal/Subject';

/** The kind of check-in shown by the history (#138). */
export type CheckinKindFilter = 'all' | 'member' | 'visitor';

@Component({
  selector: 'app-checkin-history',
  standalone: true,
  imports: [
    TableEmptyComponent,
    ZardButtonComponent,
    ZardInputComponent,
    TableCheckinsComponent,
    CardStatisticSkeletonComponent,
    TableLoadingComponent,
    TranslateModule,
    FormsModule,
  ],
  templateUrl: './checkin-history.component.html',
  styleUrl: './checkin-history.component.css',
})
export class CheckinHistoryComponent implements OnInit {
  sortByName(): void {
    this.tableSort.toggle();
    this.currentPage = 1;
    this.updateDisplayedCheckins();
  }

  readonly tableSort = new TableSort();
  protected Math = Math;
  private checkinService = inject(CheckinService);
  private route = inject(ActivatedRoute);
  private allCheckins: Checkin[] = [];
  public displayedCheckins: Checkin[] = [];
  public searchWord = '';
  public startDate = '';
  public endDate = '';
  public selectedActivityId: number | null = null;
  /** All check-ins, only the members, or only the visitor badges (#138). */
  public kind: CheckinKindFilter = 'all';
  readonly kinds: { value: CheckinKindFilter; label: string }[] = [
    { value: 'all', label: 'visitors.history.all' },
    { value: 'member', label: 'visitors.history.members' },
    { value: 'visitor', label: 'visitors.history.visitors' },
  ];
  public activities: { id: number; name: string }[] = [];
  private searchSubject = new Subject<string>();
  private checkinsRequest?: Subscription;

  public currentPage = 1;
  public pageSize = 10;
  public totalCheckins = 0;
  public isLoading = true;
  public loadError = false;
  public pageInput = 1;

  ngOnInit() {
    // `?date=YYYY-MM-DD` shows the check-ins of one day (link of the home page).
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.startDate = date;
      this.endDate = date;
    }
    this.getCheckins();
    this.searchSubject.pipe(debounceTime(500), distinctUntilChanged()).subscribe(value => {
      this.searchWord = value;
      this.currentPage = 1;
      this.updateDisplayedCheckins();
    });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalCheckins / this.pageSize));
  }

  getCheckins() {
    this.isLoading = true;
    this.loadError = false;
    // The API filters by kind (#138). A new request replaces the one that is not finished.
    const kind = this.kind;
    this.checkinsRequest?.unsubscribe();
    this.checkinsRequest = this.checkinService
      .getEveryCheckin(kind === 'all' ? undefined : kind)
      .subscribe({
        next: (result: HttpResult<Checkin[]>) => {
          if (result.success) {
            this.allCheckins = result.data || [];
            // The list of the activities comes from the complete history only.
            if (kind !== 'all') {
              this.currentPage = 1;
              this.updateDisplayedCheckins();
              this.isLoading = false;
              return;
            }
            const activities = new Map<number, string>();
            for (const checkin of this.allCheckins) {
              if (checkin.Activity?.name) {
                activities.set(checkin.activityId, checkin.Activity.name);
              }
            }
            this.activities = Array.from(activities, ([id, name]) => ({ id, name })).sort((a, b) =>
              a.name.localeCompare(b.name),
            );
            this.currentPage = 1;
            this.updateDisplayedCheckins();
          } else {
            this.loadError = true;
          }
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
          this.loadError = true;
        },
      });
  }

  get hasActiveFilters(): boolean {
    return !!(
      this.searchWord ||
      this.startDate ||
      this.endDate ||
      this.selectedActivityId !== null ||
      this.kind !== 'all'
    );
  }

  clearFilters() {
    const reload = this.kind !== 'all';
    this.selectedActivityId = null;
    this.kind = 'all';
    this.searchWord = '';
    this.startDate = '';
    this.endDate = '';
    this.currentPage = 1;
    this.searchSubject.next('');
    if (reload) {
      this.getCheckins();
    } else {
      this.updateDisplayedCheckins();
    }
  }

  search(keyWord: string) {
    this.searchSubject.next(keyWord);
  }

  setKind(kind: CheckinKindFilter) {
    if (this.kind === kind) return;
    this.kind = kind;
    this.currentPage = 1;
    this.getCheckins();
  }

  onActivityChange() {
    this.currentPage = 1;
    this.updateDisplayedCheckins();
  }

  onDateRangeChange() {
    this.currentPage = 1;
    this.updateDisplayedCheckins();
  }

  changePage(page: number) {
    this.currentPage = Math.max(1, Math.min(page, this.totalPages));
    this.pageInput = this.currentPage;
    this.updateDisplayedCheckins();
  }

  goToPage() {
    const page = Number(this.pageInput);
    if (!Number.isInteger(page) || page < 1) {
      this.pageInput = 1;
    } else if (page > this.totalPages) {
      this.pageInput = this.totalPages;
    }
    this.changePage(this.pageInput);
  }

  private updateDisplayedCheckins() {
    const filtered = sortTableRows(
      this.filterCheckins(this.searchWord, this.startDate, this.endDate),
      this.tableSort,
      checkinPersonName,
    );
    this.totalCheckins = filtered.length;

    if (this.totalCheckins > 0 && this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }

    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.displayedCheckins = filtered.slice(start, end);
    this.pageInput = this.currentPage;
  }

  private filterCheckins(name: string, startDate: string, endDate: string): Checkin[] {
    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;

    return this.allCheckins.filter(checkin => {
      if (this.selectedActivityId !== null && checkin.activityId !== this.selectedActivityId) {
        return false;
      }
      const checkInTime = new Date(checkin.checkInTime);

      if (start && checkInTime < start) {
        return false;
      }

      if (end) {
        const endOfDay = new Date(end);
        endOfDay.setHours(23, 59, 59, 999);
        if (checkInTime > endOfDay) {
          return false;
        }
      }

      if (!name) {
        return true;
      }

      const lower = name.toLowerCase();
      return (
        checkin.registrationNumber?.toString().toLowerCase().includes(lower) ||
        checkin.VisitorBadge?.label.toLowerCase().includes(lower) ||
        checkin.Member?.firstName?.toLowerCase().includes(lower) ||
        checkin.Member?.lastName?.toLowerCase().includes(lower) ||
        checkin.Activity?.name?.toLowerCase().includes(lower) ||
        checkin.visitReason?.toLowerCase().includes(lower)
      );
    });
  }
}
