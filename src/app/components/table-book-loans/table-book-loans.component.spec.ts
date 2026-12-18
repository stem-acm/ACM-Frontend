import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { BookLoan } from '@/app/interfaces/book-loan';
import { Member } from '@/app/interfaces/member';
import { TableBookLoansComponent } from './table-book-loans.component';

describe('TableBookLoansComponent', () => {
  let component: TableBookLoansComponent;
  let fixture: ComponentFixture<TableBookLoansComponent>;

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
    id: 1,
    registrationNumber: 101,
    Member: {
      firstName: 'Ada',
      lastName: 'Lovelace',
    } as Member,
    bookTitle: 'Things Fall Apart',
    borrowingDate: '2026-10-01',
    expectedReturnDate: '2026-10-08',
    effectiveReturnDate: '',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableBookLoansComponent, TranslateModule.forRoot()],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(TableBookLoansComponent);
    component = fixture.componentInstance;
    component.today = '2026-10-15';
    fixture.componentRef.setInput('data', [loan]);
    fixture.componentRef.setInput('today', '2026-10-15');
    fixture.detectChanges();
  });

  it('identifies overdue and returned loans', () => {
    expect(component.getStatus(loan)).toBe('overdue');
    expect(component.getStatus({ ...loan, effectiveReturnDate: '2026-10-07' })).toBe('returned');
  });

  it('emits the selected loan to mark it as returned', () => {
    const returned = jasmine.createSpy('returned');
    component.returned.subscribe(returned);

    component.markAsReturned(loan);

    expect(returned).toHaveBeenCalledWith(loan);
  });

  it('sorts the title and both date columns, and shows the arrow of the current order', () => {
    const sortChange = jasmine.createSpy('sortChange');
    component.sortChange.subscribe(sortChange);
    fixture.componentRef.setInput('sortBy', 'expectedReturnDate');
    fixture.componentRef.setInput('sortOrder', 'asc');
    fixture.detectChanges();

    const headers = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('.books-table-wrap th[aria-sort]'),
    );
    expect(headers.map(header => header.getAttribute('aria-sort'))).toEqual([
      'none',
      'none',
      'ascending',
    ]);
    headers[1].querySelector('button')?.click();
    expect(sortChange).toHaveBeenCalledWith('borrowingDate');
    expect(fixture.nativeElement.querySelectorAll('.books-mobile-sort button').length).toBe(3);
  });

  it('shows no arrow for the default order by creation date', () => {
    expect(component.sortDirection('bookTitle')).toBe('none');
    expect(component.sortDirection('borrowingDate')).toBe('none');
  });
});
