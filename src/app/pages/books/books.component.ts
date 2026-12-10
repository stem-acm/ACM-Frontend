import { TableSort } from '@/app/utils/table-sort';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { AddBookLoanComponent } from '@/app/components/add-book-loan/add-book-loan.component';
import { TableBookLoansComponent } from '@/app/components/table-book-loans/table-book-loans.component';
import { BookLoan } from '@/app/interfaces/book-loan';
import { BookLoanService, BookLoanStatusFilter } from '@/app/services/book-loan.service';

const BOOK_LOAN_STATUSES: BookLoanStatusFilter[] = ['all', 'active', 'overdue', 'returned'];
import { AuthService } from '@/app/services/auth.service';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';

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
export class BooksComponent implements OnInit {
  sortByName(): void {
    this.tableSort.toggle();
    this.currentPage = 1;
    this.loadLoans();
  }

  readonly tableSort = new TableSort();
  private readonly bookLoanService = inject(BookLoanService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly today = this.formatDate(new Date());
  loans: BookLoan[] = [];
  readonly pageSize = 25;
  currentPage = 1;
  totalLoans = 0;
  showAddForm = false;
  showSuccess = false;
  isLoading = false;
  loadError = '';
  searchWord = '';
  selectedStatus: BookLoanStatusFilter = 'all';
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

  changePage(page: number): void {
    if (this.isLoading || page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.loadLoans();
  }

  ngOnInit(): void {
    // `?status=overdue` opens the overdue loans (link of the home page).
    const status = this.route.snapshot.queryParamMap.get('status') as BookLoanStatusFilter | null;
    if (status && BOOK_LOAN_STATUSES.includes(status)) this.selectedStatus = status;
    this.searchSubject.pipe(debounceTime(500), distinctUntilChanged()).subscribe(value => {
      this.searchWord = value;
      this.currentPage = 1;
      this.loadLoans();
    });
    this.loadLoans();
  }

  loadLoans(): void {
    this.isLoading = true;
    this.loadError = '';
    this.bookLoanService
      .getAll(
        (this.currentPage - 1) * this.pageSize,
        this.pageSize,
        this.searchWord,
        this.selectedStatus,
        this.tableSort.key === 'createdAt' ? 'createdAt' : 'bookTitle',
        this.tableSort.direction === 'ascending' ? 'asc' : 'desc',
      )
      .subscribe({
        next: result => {
          this.loans = result.data;
          this.totalLoans = result.pagination?.total ?? result.data.length;
          this.isLoading = false;
        },
        error: error => {
          this.isLoading = false;
          this.loadError = error.error?.message || 'Unable to load book loans.';
        },
      });
  }

  search(keyword: string): void {
    this.searchSubject.next(keyword);
  }

  clearSearch(): void {
    this.searchWord = '';
    this.currentPage = 1;
    this.searchSubject.next('');
  }

  changeStatus(status: BookLoanStatusFilter): void {
    if (status === this.selectedStatus) return;
    this.selectedStatus = status;
    this.currentPage = 1;
    this.loadLoans();
  }

  get hasActiveFilters(): boolean {
    return this.searchWord !== '' || this.selectedStatus !== 'all';
  }

  clearFilters(): void {
    const hadSearch = this.searchWord !== '';
    this.selectedStatus = 'all';
    this.searchWord = '';
    this.currentPage = 1;
    if (hadSearch) this.searchSubject.next('');
    else this.loadLoans();
  }

  openAddForm(): void {
    this.showAddForm = true;
  }

  cancelAddForm(): void {
    this.showAddForm = false;
  }

  addLoan(): void {
    this.currentPage = 1;
    this.loadLoans();
    this.showAddForm = false;
    this.showSuccess = true;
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
        this.showSuccess = true;
      },
      error: error => {
        this.loadError = error.error?.message || 'Unable to return the book.';
      },
    });
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
