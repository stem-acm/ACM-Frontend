import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { AddBookLoanComponent } from '@/app/components/add-book-loan/add-book-loan.component';
import {
  BookLoanSortKey,
  TableBookLoansComponent,
} from '@/app/components/table-book-loans/table-book-loans.component';
import { BookLoan } from '@/app/interfaces/book-loan';
import {
  BookLoanCounts,
  BookLoanService,
  BookLoanSortBy,
  BookLoanStatusFilter,
} from '@/app/services/book-loan.service';
import { AuthService } from '@/app/services/auth.service';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { AfterViewInit, Component, DestroyRef, ElementRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { debounceTime, Subject } from 'rxjs';

export const BOOK_LOAN_STATUSES: BookLoanStatusFilter[] = ['all', 'active', 'overdue', 'returned'];
const BOOK_LOAN_SORT_KEYS: BookLoanSortKey[] = ['bookTitle', 'borrowingDate', 'expectedReturnDate'];
type SortOrder = 'asc' | 'desc';

/** The filters of the page, as written in the URL (#248). */
interface LoanFilters {
  status: BookLoanStatusFilter;
  search: string;
  /** null: the default order of the status (newest first, or most overdue first). */
  sort: BookLoanSortKey | null;
  order: SortOrder;
  page: number;
}

const DEFAULT_FILTERS: LoanFilters = {
  status: 'all',
  search: '',
  sort: null,
  order: 'asc',
  page: 1,
};

function readFilters(params: ParamMap): LoanFilters {
  const status = params.get('status') as BookLoanStatusFilter | null;
  const sort = params.get('sort') as BookLoanSortKey | null;
  const page = Number(params.get('page'));
  const hasSort = !!sort && BOOK_LOAN_SORT_KEYS.includes(sort);
  return {
    status: status && BOOK_LOAN_STATUSES.includes(status) ? status : 'all',
    search: params.get('search')?.trim() ?? '',
    sort: hasSort ? sort : null,
    order: hasSort && params.get('order') === 'desc' ? 'desc' : 'asc',
    page: Number.isSafeInteger(page) && page > 1 ? page : 1,
  };
}

@Component({
  selector: 'app-books',
  standalone: true,
  imports: [
    TableLoadingComponent,
    TableEmptyComponent,
    TranslateModule,
    FormsModule,
    ZardButtonComponent,
    ZardInputComponent,
    AddBookLoanComponent,
    TableBookLoansComponent,
  ],
  templateUrl: './books.component.html',
  styleUrl: './books.component.css',
})
export class BooksComponent implements OnInit, AfterViewInit {
  private readonly bookLoanService = inject(BookLoanService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly statuses = BOOK_LOAN_STATUSES;
  readonly today = this.formatDate(new Date());
  loans: BookLoan[] = [];
  counts: BookLoanCounts | null = null;
  readonly pageSize = 25;
  currentPage = 1;
  totalLoans = 0;
  showAddForm = false;
  showSuccess = false;
  isLoading = false;
  loadError = '';
  /** The text of the search box; `filters.search` is the search of the list. */
  searchWord = '';
  selectedStatus: BookLoanStatusFilter = 'all';
  private filters: LoanFilters = { ...DEFAULT_FILTERS };
  private countsSearch: string | null = null;
  private readonly searchSubject = new Subject<string>();

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalLoans / this.pageSize));
  }

  get firstLoan(): number {
    return this.totalLoans === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
  }

  get lastLoan(): number {
    return Math.min((this.currentPage - 1) * this.pageSize + this.loans.length, this.totalLoans);
  }

  /** The order sent to the API: the chosen column, else the default of the status. */
  get sort(): { sortBy: BookLoanSortBy; order: SortOrder } {
    if (this.filters.sort) return { sortBy: this.filters.sort, order: this.filters.order };
    // The overdue loans that have waited the longest come first.
    if (this.filters.status === 'overdue') return { sortBy: 'expectedReturnDate', order: 'asc' };
    return { sortBy: 'createdAt', order: 'desc' };
  }

  get hasActiveFilters(): boolean {
    return this.filters.search !== '' || this.filters.status !== 'all';
  }

  ngOnInit(): void {
    // The URL holds the filters: a refresh, a shared link or back/forward restores them.
    // `?status=overdue` is also the link of the home page.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.applyFilters(readFilters(params)));
    this.searchSubject
      .pipe(debounceTime(500), takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        const search = value.trim();
        // The list may already have this search (from the URL or after Clear filters).
        if (search === this.filters.search) return;
        this.navigate({ search, page: 1 }, true);
      });
  }

  ngAfterViewInit(): void {
    this.revealSelectedTab();
  }

  loadLoans(): void {
    this.isLoading = true;
    this.loadError = '';
    const { sortBy, order } = this.sort;
    this.bookLoanService
      .getAll(
        (this.currentPage - 1) * this.pageSize,
        this.pageSize,
        this.filters.search,
        this.selectedStatus,
        sortBy,
        order,
      )
      .subscribe({
        next: result => {
          this.loans = result.data;
          this.totalLoans = result.pagination?.total ?? result.data.length;
          this.isLoading = false;
          // A page of the URL past the end (loans returned since): show the last page.
          if (this.loans.length === 0 && this.totalLoans > 0 && this.currentPage > 1) {
            this.navigate({ page: this.totalPages }, true);
          }
        },
        error: error => {
          this.isLoading = false;
          this.loadError = error.error?.message || 'Unable to load book loans.';
        },
      });
  }

  /** A failed count request keeps the tabs, without their counts. */
  loadCounts(): void {
    const search = this.filters.search;
    this.countsSearch = search;
    this.bookLoanService.getCounts(search).subscribe({
      next: result => {
        if (search !== this.filters.search) return;
        this.counts = result.data ?? null;
        // The counts widen the tabs: reveal the selected one again once they are shown.
        setTimeout(() => this.revealSelectedTab());
      },
      error: () => {
        if (search === this.filters.search) this.counts = null;
      },
    });
  }

  changePage(page: number): void {
    if (this.isLoading || page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.navigate({ page });
  }

  search(keyword: string): void {
    this.searchSubject.next(keyword);
  }

  clearSearch(): void {
    this.searchWord = '';
    this.navigate({ search: '', page: 1 }, true);
    this.searchSubject.next('');
  }

  changeStatus(status: BookLoanStatusFilter): void {
    if (status === this.selectedStatus) return;
    // The default order of the new status applies, unless a column was chosen.
    this.navigate({ status, page: 1 });
  }

  /** Arrow keys, Home and End move between the status tabs. */
  onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = this.statuses.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % this.statuses.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + this.statuses.length) % this.statuses.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const tabs = (event.currentTarget as HTMLElement)
      .closest('[role="tablist"]')
      ?.querySelectorAll<HTMLElement>('[role="tab"]');
    tabs?.[next]?.focus();
    this.changeStatus(this.statuses[next]);
  }

  /** First click sorts ascending; the next click on the same column reverses it. */
  toggleSort(key: BookLoanSortKey): void {
    const { sortBy, order } = this.sort;
    const nextOrder: SortOrder = sortBy === key && order === 'asc' ? 'desc' : 'asc';
    this.navigate({ sort: key, order: nextOrder, page: 1 });
  }

  clearFilters(): void {
    this.searchWord = '';
    this.navigate({ ...DEFAULT_FILTERS });
    // Replaces a search still waiting for its debounce, which then does nothing.
    this.searchSubject.next('');
  }

  openAddForm(): void {
    this.showAddForm = true;
  }

  cancelAddForm(): void {
    this.showAddForm = false;
  }

  addLoan(): void {
    this.showAddForm = false;
    this.showSuccess = true;
    this.loadCounts();
    if (this.currentPage === 1) this.loadLoans();
    else this.navigate({ page: 1 });
  }

  markAsReturned(loan: BookLoan): void {
    if (!loan.id || loan.borrowingDate > this.today) return;
    this.bookLoanService.markReturned(loan.id, this.today).subscribe({
      next: result => {
        if (this.selectedStatus === 'active' || this.selectedStatus === 'overdue') {
          this.loadLoans();
        } else {
          this.loans = this.loans.map(item => (item.id === loan.id ? result.data : item));
        }
        this.loadCounts();
        this.showSuccess = true;
      },
      error: error => {
        this.loadError = error.error?.message || 'Unable to return the book.';
      },
    });
  }

  /** On a narrow screen the tabs scroll: the selected tab must be visible. */
  private revealSelectedTab(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>('.books-tab[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  /** Shows the filters of the URL: loads the list, and the counts when the search changed. */
  private applyFilters(filters: LoanFilters): void {
    this.filters = filters;
    this.selectedStatus = filters.status;
    this.currentPage = filters.page;
    this.searchWord = filters.search;
    this.loadLoans();
    if (filters.search !== this.countsSearch) this.loadCounts();
  }

  /** Writes the filters in the URL; the URL change then loads the list. */
  private navigate(changes: Partial<LoanFilters>, replaceUrl = false): void {
    const next = { ...this.filters, ...changes };
    const queryParams: Params = {};
    if (next.status !== 'all') queryParams['status'] = next.status;
    if (next.search) queryParams['search'] = next.search;
    if (next.sort) {
      queryParams['sort'] = next.sort;
      queryParams['order'] = next.order;
    }
    if (next.page > 1) queryParams['page'] = next.page;
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl });
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
