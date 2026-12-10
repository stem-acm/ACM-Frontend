import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { HttpResult } from '@/app/types/httpResult';

import { BookLoan } from '@/app/interfaces/book-loan';
import { Member } from '@/app/interfaces/member';
import { BookLoanService } from '@/app/services/book-loan.service';
import { AuthService } from '@/app/services/auth.service';
import { BooksComponent } from './books.component';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

describe('BooksComponent', () => {
  let component: BooksComponent;
  let fixture: ComponentFixture<BooksComponent>;
  let getAll: jasmine.Spy;
  const route = { snapshot: { queryParamMap: convertToParamMap({}) } };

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

  beforeEach(async () => {
    getAll = jasmine
      .createSpy('getAll')
      .and.returnValue(of({ success: true, data: [], pagination: { total: 0 } }));
    await TestBed.configureTestingModule({
      imports: [BooksComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: BookLoanService,
          useValue: {
            getAll,
            markReturned: (id: number, date: string) =>
              of({
                success: true,
                message: 'Returned',
                data: { ...loan, id, effectiveReturnDate: date },
              }),
          },
        },
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ActivatedRoute, useValue: route },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BooksComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('selects the status of ?status= (link of the home page)', () => {
    route.snapshot.queryParamMap = convertToParamMap({ status: 'overdue' });
    const overdue = TestBed.createComponent(BooksComponent);
    overdue.detectChanges();
    expect(overdue.componentInstance.selectedStatus).toBe('overdue');
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'overdue', 'createdAt', 'desc');

    route.snapshot.queryParamMap = convertToParamMap({ status: 'lost' });
    const unknown = TestBed.createComponent(BooksComponent);
    unknown.detectChanges();
    expect(unknown.componentInstance.selectedStatus).toBe('all');
    route.snapshot.queryParamMap = convertToParamMap({});
  });

  it('opens and closes the add dialog', () => {
    component.openAddForm();
    expect(component.showAddForm).toBeTrue();

    component.cancelAddForm();
    expect(component.showAddForm).toBeFalse();
  });

  it('adds a submitted loan and closes the dialog', () => {
    component.openAddForm();
    getAll.and.returnValue(of({ success: true, data: [loan], pagination: { total: 26 } }));
    component.currentPage = 2;
    component.addLoan();
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'all', 'createdAt', 'desc');
    expect(component.totalLoans).toBe(26);

    expect(component.loans.length).toBe(1);
    expect(component.loans[0].registrationNumber).toBe(101);
    expect(component.showAddForm).toBeFalse();
  });

  it('marks a loan as returned', () => {
    component.loans = [{ ...loan, id: 1, borrowingDate: component.today }];
    component.markAsReturned(component.loans[0]);

    expect(component.loans[0].effectiveReturnDate).toBe(component.today);
  });
  it('requests page offsets and displays server totals and the final partial page', () => {
    component.totalLoans = 26;
    getAll.and.returnValue(of({ success: true, data: [loan], pagination: { total: 26 } }));
    component.changePage(2);
    fixture.detectChanges();
    expect(getAll).toHaveBeenCalledWith(25, 25, '', 'all', 'createdAt', 'desc');
    expect(component.firstLoan).toBe(26);
    expect(component.lastLoan).toBe(26);
    expect(component.totalPages).toBe(2);
    const buttons = fixture.nativeElement.querySelectorAll('.books-pagination button');
    expect(buttons[0].disabled).toBeFalse();
    expect(buttons[1].disabled).toBeTrue();
    component.changePage(1);
    expect(getAll).toHaveBeenCalledWith(0, 25, '', 'all', 'createdAt', 'desc');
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

  it('searches from the first page after the same debounce as Volunteer', fakeAsync(() => {
    getAll.calls.reset();
    component.currentPage = 2;

    component.search('Ada');
    tick(499);
    expect(getAll).not.toHaveBeenCalled();

    tick(1);
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, 'Ada', 'all', 'createdAt', 'desc');
  }));

  it('clears the search and reloads all loans', fakeAsync(() => {
    component.searchWord = '2026-10-15';
    component.currentPage = 2;
    getAll.calls.reset();

    component.clearSearch();
    tick(500);

    expect(component.searchWord).toBe('');
    expect(component.currentPage).toBe(1);
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, '', 'all', 'createdAt', 'desc');
  }));

  it('combines the status filter with the current search and ignores duplicate selections', () => {
    component.searchWord = 'Ada';
    component.currentPage = 2;
    getAll.calls.reset();

    component.changeStatus('overdue');

    expect(component.currentPage).toBe(1);
    expect(component.searchWord).toBe('Ada');
    expect(getAll).toHaveBeenCalledOnceWith(0, 25, 'Ada', 'overdue', 'createdAt', 'desc');

    getAll.calls.reset();
    component.changeStatus('overdue');
    expect(getAll).not.toHaveBeenCalled();
  });

  it('clears a status-only filter immediately', () => {
    component.selectedStatus = 'returned';
    getAll.calls.reset();

    component.clearFilters();

    expect(component.selectedStatus).toBe('all');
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

  it('shows the count and Clear filters when a filter is active (searchWord)', () => {
    component.searchWord = 'Ada';
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
  });

  it('shows the count and Clear filters when a filter is active (selectedStatus)', () => {
    component.selectedStatus = 'overdue';
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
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
