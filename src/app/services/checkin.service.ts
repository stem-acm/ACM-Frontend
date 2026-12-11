import { inject, Injectable } from '@angular/core';
import { environment } from '@/environments/environment';
import { HttpClient } from '@angular/common/http';
import { HttpResult } from '@/app/types/httpResult';
import { Checkin, CheckinRequest } from '@/app/interfaces/checkin';
import { EMPTY, expand, reduce } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class CheckinService {
  private URL: string = environment.API_URL;
  private http = inject(HttpClient);

  /** Creates the check-in of a member badge or of a visitor badge (#138). */
  createCheckin(badgeData: CheckinRequest) {
    return this.http.post<HttpResult<Checkin>>(`${this.URL}/checkins`, badgeData);
  }

  /** `kind` keeps the check-ins of the members or of the visitor badges only (#138). */
  getAllCheckin(offset = 0, limit = 100, kind?: 'member' | 'visitor') {
    return this.http.get<HttpResult<Checkin[]>>(
      `${this.URL}/checkins?offset=${offset}&limit=${limit}${kind ? `&kind=${kind}` : ''}`,
    );
  }

  /** Read every API page so combined history filters and totals include all records. */
  getEveryCheckin(kind?: 'member' | 'visitor') {
    const limit = 100;
    return this.getAllCheckin(0, limit, kind).pipe(
      expand((result, index) =>
        result.success && result.pagination?.hasMore
          ? this.getAllCheckin((index + 1) * limit, limit, kind)
          : EMPTY,
      ),
      reduce((all, page) => ({
        ...page,
        success: all.success && page.success,
        data: [...all.data, ...(page.data ?? [])],
      })),
    );
  }
}
