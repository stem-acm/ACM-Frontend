import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { HttpResult } from '@/app/types/httpResult';

import { BookLoan } from '@/app/interfaces/book-loan';
import { Member } from '@/app/interfaces/member';
import { BookLoanService } from '@/app/services/book-loan.service';
import { AuthService } from '@/app/services/auth.service';
import { BooksComponent } from './books.component';
import {
  ActivatedRoute,
  convertToParamMap,
  NavigationExtras,
  Params,
  Router,
} from '@angular/router';

describe('BooksComponent', () => {
  let component: BooksComponent;
  let fixture: ComponentFixture<BooksComponent>;
  let getAll: jasmine.Spy;
  let getCounts: jasmine.Spy;
  let navigate: jasmine.Spy;
  /** The query params of the URL: a navigation of the page changes them, as the router does. */
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const counts = { all: 12, active: 5, overdue: 2, returned: 5 };
  const loan: BookLoan = {
    User: {
      id: 1,
      username: 'librarian',
      email: 'librarian@example.com',
      role: 'admin',
      active: true,
      permissions: {},
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    registrationNumber: 101,
    Member: {
      firstName: 'Ada',
      lastName: 'Lovelace',
    } as Member,
    bookTitle: 'Things Fall Apart',
    borrowingDate: '2026-10-15',
    expectedReturnDate: '2026-10-22',
    effectiveReturnDate: '',
  };

  function setUp(params: Params = {}) {
    // A previous component would also follow the URL.
    fixture?.destroy();
    queryParams.next(convertToParamMap(params));
    fixture = TestBed.createComponent(BooksComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** The query params of the last navigation. */
  function lastUrl(): Params {
    return (navigate.calls.mostRecent().args[1] as NavigationExtras).queryParams ?? {};
  }

  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    getAll = jasmine
      .createSpy('getAll')
      .and.returnValue(of({ success: true, data: [], pagination: { total: 0 } }));
    getCounts = jasmine.createSpy('getCounts').and.returnValue(of({ success: true, data: counts }));
    await TestBed.configureTestingModule({
      imports: [BooksComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: BookLoanService,
          useValue: {
            getAll,
            getCounts,
            markReturned: (id: number, date: string) =>
              of({
                success: true,
                message: 'Returned',
                data: { ...loan, id, effectiveReturnDate: date },
              }),
          },
        },
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams } },
      ],
    }).compileComponents();
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.callFake(
      (_commands: unknown[], extras?: NavigationExtras) => {
        queryParams.next(convertToParamMap(extras?.queryParams ?? {}));
        return Promise.resolve(true);
      },
    );
    setUp();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('selects the status of ?status= (link of the home page), most overdue first', () => {
    getAll.calls.reset();
    setUp({ status: 'overdue' });
    expect(component.selectedStatus).toBe('overdue');
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'overdue', 'expectedReturnDate', 'asc');

    setUp({ status: 'lost' });
    expect(component.selectedStatus).toBe('all');
  });

  it('restores the search, sort and page of the URL and ignores invalid values', () => {
    getAll.calls.reset();
    setUp({ status: 'returned', search: 'Ada', sort: 'borrowingDate', order: 'desc', page: '3' });
    expect(component.searchWord).toBe('Ada');
    expect(component.currentPage).toBe(3);
    expect(getAll).toHaveBeenCalledWith(50, 25, 'Ada', 'returned', 'borrowingDate', 'desc');
    expect(getCounts).toHaveBeenCalledWith('Ada');

    getAll.calls.reset();
    setUp({ sort: 'password', order: 'sideways', page: '-2' });
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'all', 'createdAt', 'desc');
  });

  it('follows back and forward: a new URL loads its filters', () => {
    getAll.calls.reset();
    queryParams.next(convertToParamMap({ status: 'active', page: '2' }));
    expect(component.selectedStatus).toBe('active');
    expect(getAll).toHaveBeenCalledOnceWith(25, 25, '', 'active', 'createdAt', 'desc');
  });

  it('shows a tab with its count for each status and selects one on click', () => {
    fixture.detectChanges();
    const tabs = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    );
    expect(tabs.map(tab => tab.dataset['status'])).toEqual([
      'all',
      'active',
      'overdue',
      'returned',
    ]);
    expect(tabs.map(tab => tab.querySelector('.books-tab-count')?.textContent)).toEqual([
      '12',
      '5',
      '2',
      '5',
    ]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[2].querySelector('.books-tab-count--alert')).not.toBeNull();

    tabs[2].click();
    fixture.detectChanges();
    expect(lastUrl()).toEqual({ status: 'overdue' });
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
  });

  it('moves between the tabs with the arrow keys', () => {
    fixture.detectChanges();
    const tabs = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    );
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.selectedStatus).toBe('returned');
    fixture.detectChanges();
    tabs[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.selectedStatus).toBe('all');
  });

  it('hides the counts when they fail to load, and keeps the list', () => {
    getCounts.and.returnValue(throwError(() => new Error('Failed')));
    setUp({ search: 'Ada' });
    fixture.detectChanges();
    expect(component.counts).toBeNull();
    expect(fixture.nativeElement.querySelector('.books-tab-count')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[role="tab"]').length).toBe(4);
  });

  it('sorts a column ascending, then descending, from the first page', () => {
    queryParams.next(convertToParamMap({ page: '2' }));
    getAll.calls.reset();
    component.toggleSort('expectedReturnDate');
    expect(lastUrl()).toEqual({ sort: 'expectedReturnDate', order: 'asc' });
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'all', 'expectedReturnDate', 'asc');

    component.toggleSort('expectedReturnDate');
    expect(lastUrl()).toEqual({ sort: 'expectedReturnDate', order: 'desc' });

    component.toggleSort('bookTitle');
    expect(lastUrl()).toEqual({ sort: 'bookTitle', order: 'asc' });
  });

  it('reverses the default order of the Overdue tab on the first click on its column', () => {
    setUp({ status: 'overdue' });
    component.toggleSort('expectedReturnDate');
    expect(lastUrl()).toEqual({ status: 'overdue', sort: 'expectedReturnDate', order: 'desc' });
  });

  it('opens and closes the add dialog', () => {
    component.openAddForm();
    expect(component.showAddForm).toBeTrue();

    component.cancelAddForm();
    expect(component.showAddForm).toBeFalse();
  });

  it('adds a submitted loan, goes back to the first page and reloads the counts', () => {
    queryParams.next(convertToParamMap({ page: '2' }));
    component.openAddForm();
    getAll.and.returnValue(of({ success: true, data: [loan], pagination: { total: 26 } }));
    getCounts.calls.reset();
    component.addLoan();
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'all', 'createdAt', 'desc');
    expect(getCounts).toHaveBeenCalledTimes(1);
    expect(component.totalLoans).toBe(26);
    expect(component.loans.length).toBe(1);
    expect(component.showAddForm).toBeFalse();
  });

  it('marks a loan as returned and reloads the counts', () => {
    getCounts.calls.reset();
    component.loans = [{ ...loan, id: 1, borrowingDate: component.today }];
    component.markAsReturned(component.loans[0]);

    expect(component.loans[0].effectiveReturnDate).toBe(component.today);
    expect(getCounts).toHaveBeenCalledTimes(1);
  });

  it('requests page offsets, writes the page in the URL and displays the final partial page', () => {
    component.totalLoans = 26;
    getAll.and.returnValue(of({ success: true, data: [loan], pagination: { total: 26 } }));
    component.changePage(2);
    fixture.detectChanges();
    expect(lastUrl()).toEqual({ page: 2 });
    expect(getAll).toHaveBeenCalledWith(25, 25, '', 'all', 'createdAt', 'desc');
    expect(component.firstLoan).toBe(26);
    expect(component.lastLoan).toBe(26);
    expect(component.totalPages).toBe(2);
    const buttons = fixture.nativeElement.querySelectorAll('.books-pagination button');
    expect(buttons[0].disabled).toBeFalse();
    expect(buttons[1].disabled).toBeTrue();
    component.changePage(1);
    expect(lastUrl()).toEqual({});
  });

  it('shows the last page when the page of the URL is past the end', () => {
    getAll.and.callFake((offset: number) =>
      of({ success: true, data: offset >= 50 ? [] : [loan], pagination: { total: 30 } }),
    );
    setUp({ page: '5' });
    expect(lastUrl()).toEqual({ page: 2 });
    expect((navigate.calls.mostRecent().args[1] as NavigationExtras).replaceUrl).toBeTrue();
    expect(component.currentPage).toBe(2);
  });

  it('prevents invalid navigation and duplicate requests while loading', () => {
    component.totalLoans = 60;
    const response = new Subject<HttpResult<BookLoan[]>>();
    getAll.and.returnValue(response);
    getAll.calls.reset();
    component.changePage(0);
    component.changePage(4);
    component.changePage(1);
    expect(getAll).not.toHaveBeenCalled();
    component.changePage(2);
    component.changePage(3);
    expect(getAll).toHaveBeenCalledTimes(1);
    expect(component.currentPage).toBe(2);
    response.next({
      success: true,
      message: '',
      data: [loan],
      pagination: { total: 60, offset: 25, limit: 25, hasMore: true },
    });
    response.complete();
  });

  it('retries a failed page and handles an empty list', () => {
    expect(component.firstLoan).toBe(0);
    expect(component.lastLoan).toBe(0);
    expect(component.totalPages).toBe(1);
    component.totalLoans = 26;
    getAll.and.returnValue(throwError(() => new Error('Failed')));
    component.changePage(2);
    expect(component.loadError).toBeTruthy();
    getAll.and.returnValue(of({ success: true, data: [loan], pagination: { total: 26 } }));
    component.loadLoans();
    expect(getAll).toHaveBeenCalledWith(25, 25, '', 'all', 'createdAt', 'desc');
    expect(component.loadError).toBe('');
    expect(component.loans).toEqual([loan]);
  });

  it('searches from the first page after the debounce, without a new history entry', fakeAsync(() => {
    queryParams.next(convertToParamMap({ page: '2' }));
    getAll.calls.reset();
    getCounts.calls.reset();

    component.search('Ada');
    tick(499);
    expect(getAll).not.toHaveBeenCalled();

    tick(1);
    expect(lastUrl()).toEqual({ search: 'Ada' });
    expect((navigate.calls.mostRecent().args[1] as NavigationExtras).replaceUrl).toBeTrue();
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, 'Ada', 'all', 'createdAt', 'desc');
    expect(getCounts).toHaveBeenCalledOnceWith('Ada');
  }));

  it('clears the search and reloads all loans', fakeAsync(() => {
    setUp({ search: '2026-10-15', page: '2' });
    getAll.calls.reset();

    component.clearSearch();
    tick(500);

    expect(component.searchWord).toBe('');
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, '', 'all', 'createdAt', 'desc');
  }));

  it('combines the status with the current search and ignores duplicate selections', () => {
    setUp({ search: 'Ada', page: '2' });
    getAll.calls.reset();
    getCounts.calls.reset();

    component.changeStatus('overdue');

    expect(lastUrl()).toEqual({ status: 'overdue', search: 'Ada' });
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, 'Ada', 'overdue', 'expectedReturnDate', 'asc');
    // The counts follow the search, not the status.
    expect(getCounts).not.toHaveBeenCalled();

    getAll.calls.reset();
    component.changeStatus('overdue');
    expect(getAll).not.toHaveBeenCalled();
  });

  it('clears the status, the search, the sort and the page', () => {
    setUp({ status: 'returned', search: 'Ada', sort: 'bookTitle', order: 'desc', page: '2' });
    getAll.calls.reset();

    component.clearFilters();

    expect(lastUrl()).toEqual({});
    expect(component.selectedStatus).toBe('all');
    expect(component.searchWord).toBe('');
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, '', 'all', 'createdAt', 'desc');
  });

  function renderSummary(total: number): HTMLElement {
    component.isLoading = false;
    component.loadError = '';
    component.totalLoans = total;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.acm-filter-summary');
  }

  it('shows the result count below the search bar without Clear filters when no filter is active', () => {
    const summary = renderSummary(40);
    expect(summary.getAttribute('role')).toBe('status');
    expect(summary.textContent).toContain('ux.results');
    expect(summary.querySelector('button')).toBeNull();
  });

  it('shows the count and Clear filters when a filter is active (search)', () => {
    setUp({ search: 'Ada' });
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
  });

  it('shows the count and Clear filters when a filter is active (status)', () => {
    setUp({ status: 'overdue' });
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
  });

  it('hides the count while loading', () => {
    renderSummary(40);
    component.isLoading = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.acm-filter-summary').textContent).not.toContain(
      'ux.results',
    );
  });
});
