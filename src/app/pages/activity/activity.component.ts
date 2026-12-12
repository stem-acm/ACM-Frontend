import { TableSort } from '@/app/utils/table-sort';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { ZardButtonComponent } from '@/shared/components/button';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { AuthService } from '@/app/services/auth.service';
import { AddActivityComponent } from '@/app/components/add-activity/add-activity.component';
import { Activity, ActivityFilters, ActivityPeriod, DayOfWeek } from '@/app/interfaces/activity';
import { ActivityService } from '@/app/services/activity.service';
import { AppComponent } from '@/app/app.component';
import { HttpResult } from '@/app/types/httpResult';
import { TableActivitiesComponent } from '@/app/components/table-activities/table-activities.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';

export type ActivityStatusFilter = 'all' | 'active' | 'inactive';
export type ActivityTypeFilter = 'all' | 'periodic' | 'oneOff';
export type ActivityDayFilter = 'all' | DayOfWeek;
export type ActivityPeriodFilter = 'all' | ActivityPeriod;

export const ACTIVITY_STATUS_FILTERS: ActivityStatusFilter[] = ['all', 'active', 'inactive'];
export const ACTIVITY_TYPE_FILTERS: ActivityTypeFilter[] = ['all', 'periodic', 'oneOff'];
export const ACTIVITY_DAY_FILTERS: ActivityDayFilter[] = [
  'all',
  'everyday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
export const ACTIVITY_PERIOD_FILTERS: ActivityPeriodFilter[] = [
  'all',
  'current',
  'upcoming',
  'ended',
];

/** The value of a query parameter when it is one of the options, else `'all'`. */
function readFilter<T extends string>(value: string | null, options: T[]): T | 'all' {
  return value && options.includes(value as T) ? (value as T) : 'all';
}

@Component({
  selector: 'app-activity',
  standalone: true,
  imports: [
    TableEmptyComponent,
    ZardButtonComponent,
    CommonModule,
    AddActivityComponent,
    TableActivitiesComponent,
    TableLoadingComponent,
    FormsModule,
    TranslateModule,
  ],
  templateUrl: './activity.component.html',
  styleUrl: './activity.component.css',
})
export class ActivityComponent implements OnInit {
  sortByName(): void {
    this.tableSort.toggle();
    this.currentPage = 1;
    this.getActivityList();
  }

  readonly tableSort = new TableSort();
  public auth = inject(AuthService);
  protected Math = Math;
  public activity!: Activity[];
  public activityToUpdate!: Activity;
  public showAddForm = false;
  public title = 'New Activity';
  public mode: 'insert' | 'update' = 'insert';
  public searchWord = '';
  private searchSubject = new Subject<string>();
  /** The search of the last request of the list. */
  private loadedSearch = '';
  public isLoading = false;
  public loadError = false;

  readonly statusOptions = ACTIVITY_STATUS_FILTERS;
  readonly typeOptions = ACTIVITY_TYPE_FILTERS;
  readonly dayOptions = ACTIVITY_DAY_FILTERS;
  readonly periodOptions = ACTIVITY_PERIOD_FILTERS;
  public statusFilter: ActivityStatusFilter = 'all';
  public typeFilter: ActivityTypeFilter = 'all';
  public dayFilter: ActivityDayFilter = 'all';
  public periodFilter: ActivityPeriodFilter = 'all';

  public currentPage = 1;
  public pageSize = 100;
  public totalActivities = 0;
  public pageInput = 1;

  private activityService = inject(ActivityService);
  private app = inject(AppComponent);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  ngOnInit() {
    // `?search=<name>` opens the list filtered on an activity (links of the home page).
    // The filters are in the URL too, so a refresh or a shared link keeps them.
    const params = this.route.snapshot.queryParamMap;
    this.searchWord = params.get('search')?.trim() ?? '';
    this.statusFilter = readFilter(params.get('status'), ACTIVITY_STATUS_FILTERS);
    this.typeFilter = readFilter(params.get('type'), ACTIVITY_TYPE_FILTERS);
    this.dayFilter = readFilter(params.get('day'), ACTIVITY_DAY_FILTERS);
    this.periodFilter = readFilter(params.get('period'), ACTIVITY_PERIOD_FILTERS);
    this.searchSubject.pipe(debounceTime(500)).subscribe(value => {
      // The list may already have this search (from the URL or after Clear filters).
      if (value === this.loadedSearch) return;
      this.searchWord = value;
      this.currentPage = 1;
      this.syncUrl();
      this.getActivityList();
    });
    this.getActivityList();
  }

  getActivityList() {
    this.loadedSearch = this.searchWord;
    this.isLoading = true;
    this.loadError = false;
    this.activityService
      .getAllActivity(
        (this.currentPage - 1) * this.pageSize,
        this.pageSize,
        this.searchWord,
        this.tableSort.key === 'createdAt' ? 'createdAt' : 'name',
        this.tableSort.direction === 'ascending' ? 'asc' : 'desc',
        this.apiFilters,
      )
      .subscribe({
        next: (result: HttpResult<Activity[]>) => {
          if (result.success && result.data) {
            this.activity = result.data;
            this.totalActivities = result.pagination?.total ?? result.data.length;

            if (result.pagination) {
              if (this.activity.length === 0 && this.currentPage > 1) {
                this.currentPage--;
                this.getActivityList();
                return;
              }
            }
          } else {
            this.loadError = true;
          }
          this.pageInput = this.currentPage;
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
          this.loadError = true;
        },
      });
  }

  get totalPages(): number {
    return Math.ceil(this.totalActivities / this.pageSize);
  }

  changePage(page: number) {
    this.currentPage = Math.max(1, Math.min(page, this.totalPages));
    this.pageInput = this.currentPage;
    this.getActivityList();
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

  addActivity() {
    this.mode = 'insert';
    this.title = 'New Activity';
    this.activityToUpdate = undefined!;
    this.showAddForm = true;
  }

  cancelForm(event: boolean) {
    if (event) this.showAddForm = false;
  }

  closeForm(event: boolean) {
    if (event) {
      this.showAddForm = false;
      this.getActivityList();
    }
  }

  showAlert(event: string) {
    this.app.showToast(event);
    this.getActivityList();
  }

  clickEdit(event: Activity) {
    this.mode = 'update';
    this.title = 'Update Activity';
    this.showAddForm = true;
    this.activityToUpdate = event;
  }

  showToast(event: { data: Activity; message: string }) {
    if (event) this.showAddForm = false;
    this.app.showToast(event.message);
    this.activityToUpdate = event.data;
    this.getActivityList();
  }

  search(keyWord: string) {
    this.searchSubject.next(keyWord);
  }

  /** The filters of the selects, as the API takes them. */
  get apiFilters(): ActivityFilters {
    const filters: ActivityFilters = {};
    if (this.statusFilter !== 'all') filters.isActive = this.statusFilter === 'active';
    if (this.typeFilter !== 'all') filters.isPeriodic = this.typeFilter === 'periodic';
    if (this.dayFilter !== 'all') filters.dayOfWeek = this.dayFilter;
    if (this.periodFilter !== 'all') filters.period = this.periodFilter;
    return filters;
  }

  get hasActiveFilters(): boolean {
    return (
      this.searchWord !== '' ||
      this.statusFilter !== 'all' ||
      this.typeFilter !== 'all' ||
      this.dayFilter !== 'all' ||
      this.periodFilter !== 'all'
    );
  }

  /** A select changed: the list starts again at the first page. */
  applyFilters() {
    this.currentPage = 1;
    this.syncUrl();
    this.getActivityList();
  }

  /** Resets the search and every filter, and loads the list once. */
  clearFilters() {
    this.statusFilter = 'all';
    this.typeFilter = 'all';
    this.dayFilter = 'all';
    this.periodFilter = 'all';
    this.searchWord = '';
    this.currentPage = 1;
    this.syncUrl();
    this.getActivityList();
    // Replaces a search still waiting for its debounce, which then does nothing.
    this.searchSubject.next('');
  }

  /** Writes the search and the filters in the URL, without a new history entry. */
  private syncUrl() {
    const queryParams: Params = {};
    if (this.searchWord) queryParams['search'] = this.searchWord;
    if (this.statusFilter !== 'all') queryParams['status'] = this.statusFilter;
    if (this.typeFilter !== 'all') queryParams['type'] = this.typeFilter;
    if (this.dayFilter !== 'all') queryParams['day'] = this.dayFilter;
    if (this.periodFilter !== 'all') queryParams['period'] = this.periodFilter;
    const url = this.router.parseUrl(this.router.url);
    url.queryParams = queryParams;
    void this.router.navigateByUrl(url, { replaceUrl: true });
  }
}
