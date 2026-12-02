import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, reduce } from 'rxjs';
import { environment } from '@/environments/environment';
import { HttpResult } from '@/app/types/httpResult';
import { Member } from '@/app/interfaces/member';

export type MemberSortKey = 'id' | 'firstName' | 'lastName' | 'joinDate' | 'name' | 'createdAt';

export interface MemberPageQuery {
  offset: number;
  limit: number;
  search?: string;
  studyPlaces?: string;
  sortBy?: MemberSortKey;
  order?: 'asc' | 'desc';
}

export interface QRCodeData {
  registrationNumber: number;
  signature: string;
}

@Injectable({
  providedIn: 'root',
})
export class MemberService {
  private URL: string = environment.API_URL;
  private http = inject(HttpClient);

  getAllMembers(offset = 0, limit = 10, search = '', studyPlaces = '') {
    let url = `${this.URL}/members?offset=${offset}&limit=${limit}&search=${search}`;
    if (studyPlaces) {
      url += `&studyPlaces=${encodeURIComponent(studyPlaces)}`;
    }
    return this.http.get<HttpResult<Member[]>>(url);
  }

  /** One page of members, filtered and sorted by the API. */
  getMembersPage({ offset, limit, search, studyPlaces, sortBy, order }: MemberPageQuery) {
    let params = new HttpParams().set('offset', offset).set('limit', limit);
    if (search) params = params.set('search', search);
    if (studyPlaces) params = params.set('studyPlaces', studyPlaces);
    if (sortBy) params = params.set('sortBy', sortBy);
    if (order) params = params.set('order', order);
    return this.http.get<HttpResult<Member[]>>(`${this.URL}/members`, { params });
  }

  /** Every member, read page by page: the API returns at most 100 rows per request. */
  getEveryMember(search = '', studyPlaces = '') {
    const limit = 100;
    return this.getAllMembers(0, limit, search, studyPlaces).pipe(
      expand((result, index) =>
        result.success && result.pagination?.hasMore
          ? this.getAllMembers((index + 1) * limit, limit, search, studyPlaces)
          : EMPTY,
      ),
      reduce((all, page) => ({
        ...page,
        success: all.success && page.success,
        data: [...all.data, ...(page.data ?? [])],
      })),
    );
  }

  getStudyPlaces() {
    return this.http.get<HttpResult<string[]>>(`${this.URL}/members/study-places`);
  }

  getMemberById(id: number) {
    return this.http.get<HttpResult<Member>>(`${this.URL}/members/${id}`);
  }

  getMemberByRegistrationNumber(registrationNumber: string) {
    return this.http.get<HttpResult<Member>>(
      `${this.URL}/members/registration/${registrationNumber}`,
    );
  }

  getQRCodeData(registrationNumber: number) {
    return this.http.get<HttpResult<QRCodeData>>(
      `${this.URL}/members/registration/${registrationNumber}/qr-code`,
    );
  }

  addMember(member: Member, photo?: File | null) {
    return this.http.post<HttpResult<Member>>(
      `${this.URL}/members`,
      this.toFormData(member, photo),
    );
  }

  updateMember(member: Member, photo?: File | null, removePhoto = false) {
    return this.http.put<HttpResult<Member>>(
      `${this.URL}/members/${member.registrationNumber}`,
      this.toFormData(member, photo, removePhoto),
    );
  }

  deleteMember(registrationNumber: number) {
    return this.http.delete<HttpResult<null>>(`${this.URL}/members/${registrationNumber}`);
  }

  private toFormData(member: Member, photo?: File | null, removePhoto = false): FormData {
    const formData = new FormData();
    const excluded = new Set(['registrationNumber', 'profileImage', 'createdAt', 'updatedAt']);
    for (const [key, value] of Object.entries(member)) {
      if (excluded.has(key)) continue;
      formData.append(key, value == null ? '' : String(value));
    }
    if (photo) formData.append('photo', photo, photo.name);
    if (removePhoto) formData.append('removeProfileImage', 'true');
    return formData;
  }
}
