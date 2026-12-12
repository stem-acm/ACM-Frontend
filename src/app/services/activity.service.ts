import { inject, Injectable } from '@angular/core';
import { environment } from '@/environments/environment';
import { HttpClient, HttpContext } from '@angular/common/http';
import { HttpResult } from '@/app/types/httpResult';
import { Activity, ActivityFilters } from '@/app/interfaces/activity';
import { BACKGROUND_REQUEST } from './member-photo.service';

@Injectable({
  providedIn: 'root',
})
export class ActivityService {
  private URL: string = environment.API_URL;
  private http = inject(HttpClient);

  // Get all activities
  getAllActivity(
    offset = 0,
    limit = 10,
    search = '',
    sortBy: 'createdAt' | 'name' = 'createdAt',
    order: 'asc' | 'desc' = 'desc',
    filters: ActivityFilters = {},
  ) {
    const params = new URLSearchParams({
      offset: String(offset),
      limit: String(limit),
      search,
      sortBy,
      order,
    });
    // A filter left out is not sent: without `isActive` the API returns active and inactive
    // activities (#204).
    if (filters.isActive !== undefined) params.set('isActive', String(filters.isActive));
    if (filters.isPeriodic !== undefined) params.set('isPeriodic', String(filters.isPeriodic));
    if (filters.dayOfWeek) params.set('dayOfWeek', filters.dayOfWeek);
    if (filters.period) params.set('period', filters.period);
    return this.http.get<HttpResult<Activity[]>>(`${this.URL}/activities?${params}`);
  }

  /**
   * A page of the list of the check-in page: only the active activities of today, in the
   * order of the check-in page. The server filters and sorts them (stem-acm/ACM-Backend#93,
   * stem-acm/ACM-Backend#92).
   *
   * The request does not use the HTTP cache: the list changes when a different device adds
   * an activity, and the check-in page then asks for it again. It shows no spinner: the
   * check-in page has its own loading state.
   */
  getTodayActivities(offset: number, limit: number) {
    return this.http.get<HttpResult<Activity[]>>(
      `${this.URL}/activities?today=true&isActive=true&offset=${offset}&limit=${limit}`,
      { context: new HttpContext().set(BACKGROUND_REQUEST, true) },
    );
  }

  getActivityById(id: number) {
    return this.http.get<HttpResult<Activity>>(`${this.URL}/activities/${id}`);
  }

  addActivity(activity: Activity) {
    return this.http.post<HttpResult<Activity>>(`${this.URL}/activities`, activity);
  }

  updateActivity(activity: Activity) {
    // An activity read from an API that still has the image column carries `image: null`,
    // and that API rejects null on update. The client never sends the field.
    const { image: _image, ...body } = activity as Activity & { image?: unknown };
    return this.http.put<HttpResult<Activity>>(`${this.URL}/activities/${activity.id}`, body);
  }

  /**
   * Activates or deactivates an activity (#204). Only the status is sent: the other fields
   * stay as they are on the server, and its check-ins are kept.
   */
  setActivityActive(id: number, isActive: boolean) {
    return this.http.put<HttpResult<Activity>>(`${this.URL}/activities/${id}`, { isActive });
  }

  deleteActivity(id: number) {
    return this.http.delete<HttpResult<null>>(`${this.URL}/activities/${id}`);
  }
}
