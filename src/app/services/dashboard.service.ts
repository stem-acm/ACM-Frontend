import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { HttpResult } from '@/app/types/httpResult';
import { environment } from '@/environments/environment';
import { Statistics } from '@/app/interfaces/statistics';
import { HttpCacheService } from '@/app/services/http-cache.service';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private http = inject(HttpClient);
  private cache = inject(HttpCacheService);
  private URL: string = environment.API_URL;

  /**
   * The data of the home page. Never from the cache: the counts and the activity statuses
   * follow the clock and the work done on the other pages.
   */
  getStatistic() {
    this.cache.invalidate(`${this.URL}/dashboard`);
    return this.http.get<HttpResult<Statistics>>(`${this.URL}/dashboard`);
  }
}
