import { BookLoan, BookLoanInput } from '@/app/interfaces/book-loan';
import { HttpResult } from '@/app/types/httpResult';
import { environment } from '@/environments/environment';
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type BookLoanStatusFilter = 'all' | 'active' | 'overdue' | 'returned';
export type BookLoanSortBy = 'createdAt' | 'bookTitle' | 'borrowingDate' | 'expectedReturnDate';
export type BookLoanCounts = Record<BookLoanStatusFilter, number>;

@Injectable({ providedIn: 'root' })
export class BookLoanService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.API_URL}/book-loans`;

  getAll(
    offset = 0,
    limit = 100,
    search = '',
    status: BookLoanStatusFilter = 'all',
    sortBy: BookLoanSortBy = 'createdAt',
    order: 'asc' | 'desc' = 'desc',
  ) {
    const params = new HttpParams()
      .set('offset', offset)
      .set('limit', limit)
      .set('search', search)
      .set('status', status)
      .set('sortBy', sortBy)
      .set('order', order);
    return this.http.get<HttpResult<BookLoan[]>>(this.url, { params });
  }

  /** Number of loans of each status among those matching the search. */
  getCounts(search = '') {
    const params = new HttpParams().set('search', search);
    return this.http.get<HttpResult<BookLoanCounts>>(`${this.url}/counts`, { params });
  }

  getTitles(search: string) {
    const params = new HttpParams().set('search', search).set('limit', 10);
    return this.http.get<HttpResult<string[]>>(`${this.url}/titles`, { params });
  }

  getById(id: number) {
    return this.http.get<HttpResult<BookLoan>>(`${this.url}/${id}`);
  }

  create(loan: BookLoanInput) {
    return this.http.post<HttpResult<BookLoan>>(this.url, {
      registrationNumber: loan.registrationNumber,
      bookTitle: loan.bookTitle,
      borrowingDate: loan.borrowingDate,
      expectedReturnDate: loan.expectedReturnDate,
      effectiveReturnDate: loan.effectiveReturnDate || null,
    });
  }

  update(loan: BookLoanInput & Pick<BookLoan, 'id'>) {
    return this.http.put<HttpResult<BookLoan>>(`${this.url}/${loan.id}`, {
      registrationNumber: loan.registrationNumber,
      bookTitle: loan.bookTitle,
      borrowingDate: loan.borrowingDate,
      expectedReturnDate: loan.expectedReturnDate,
      effectiveReturnDate: loan.effectiveReturnDate || null,
    });
  }

  markReturned(id: number, effectiveReturnDate: string) {
    return this.http.patch<HttpResult<BookLoan>>(`${this.url}/${id}/return`, {
      effectiveReturnDate,
    });
  }
}
