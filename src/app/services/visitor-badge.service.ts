import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '@/environments/environment';
import { HttpResult } from '@/app/types/httpResult';
import { VisitorBadge, VisitorBadgeQRCodeData } from '@/app/interfaces/visitor-badge';

/** The visitor badges of the Settings page (#138), feature `visitors.badges`. */
@Injectable({
  providedIn: 'root',
})
export class VisitorBadgeService {
  private http = inject(HttpClient);
  private URL = `${environment.API_URL}/visitor-badges`;

  getVisitorBadges() {
    return this.http.get<HttpResult<VisitorBadge[]>>(this.URL);
  }

  createVisitorBadge(label: string) {
    return this.http.post<HttpResult<VisitorBadge>>(this.URL, { label });
  }

  updateVisitorBadge(id: number, changes: { label?: string; isActive?: boolean }) {
    return this.http.put<HttpResult<VisitorBadge>>(`${this.URL}/${id}`, changes);
  }

  deleteVisitorBadge(id: number) {
    return this.http.delete<HttpResult<null>>(`${this.URL}/${id}`);
  }

  getQRCodeData(id: number) {
    return this.http.get<HttpResult<VisitorBadgeQRCodeData>>(`${this.URL}/${id}/qr-code`);
  }
}
