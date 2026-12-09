import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, reduce, tap } from 'rxjs';
import { environment } from '@/environments/environment';
import { HttpResult } from '@/app/types/httpResult';
import { Member } from '@/app/interfaces/member';
import { HttpCacheService } from '@/app/services/http-cache.service';

export type MemberSortKey =
  | 'id'
  | 'firstName'
  | 'lastName'
  | 'joinDate'
  | 'name'
  | 'createdAt'
  | 'lastVisit';

export const MEMBER_TABS = ['all', 'print', 'complete'] as const;
export type MemberTab = (typeof MEMBER_TABS)[number];
export const MEMBER_JOINED = ['month', '3m', 'year', 'old'] as const;
export type MemberJoined = (typeof MEMBER_JOINED)[number];
export const MEMBER_LAST_VISIT = ['30d', 'inactive90', 'never'] as const;
export type MemberLastVisit = (typeof MEMBER_LAST_VISIT)[number];

/** The tab, the search and the filters of the members list. The API combines them with AND. */
export interface MemberFilterQuery {
  tab?: MemberTab;
  search?: string;
  /** Comma list; the API returns the members of one of the places. */
  studyPlaces?: string;
  /** Comma list; the API returns the members with one of the occupations. */
  occupations?: string;
  joined?: MemberJoined | null;
  lastVisit?: MemberLastVisit | null;
}

export interface MemberPageQuery extends MemberFilterQuery {
  offset: number;
  limit: number;
  sortBy?: MemberSortKey;
  order?: 'asc' | 'desc';
}

/**
 * Counts of GET /members/counts. `tabs`: each tab with the search and all the filters. The
 * other groups: each option in the current tab, without the filter of its own group.
 */
export interface MemberCounts {
  tabs: Record<MemberTab, number>;
  occupations: Partial<Record<string, number>>;
  /** One count per place of GET /members/study-places. */
  studyPlaces: Partial<Record<string, number>>;
  joined: Record<MemberJoined, number>;
  lastVisit: Record<MemberLastVisit, number>;
}

export interface CardPrintResult {
  cardPrintedAt: string;
  registrationNumbers: number[];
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
  private cache = inject(HttpCacheService);

  /**
   * Drops every cached member read. The cache interceptor cannot do it when API_URL is relative
   * (production), so the writes that change what the members pages show do it here.
   */
  private invalidateMembers() {
    this.cache.invalidate(`${this.URL}/members`);
  }

  getAllMembers(offset = 0, limit = 10, search = '', studyPlaces = '') {
    let url = `${this.URL}/members?offset=${offset}&limit=${limit}&search=${search}`;
    if (studyPlaces) {
      url += `&studyPlaces=${encodeURIComponent(studyPlaces)}`;
    }
    return this.http.get<HttpResult<Member[]>>(url);
  }

  private filterParams(params: HttpParams, query: MemberFilterQuery): HttpParams {
    const { tab, search, studyPlaces, occupations, joined, lastVisit } = query;
    if (tab && tab !== 'all') params = params.set('tab', tab);
    if (search) params = params.set('search', search);
    if (studyPlaces) params = params.set('studyPlaces', studyPlaces);
    if (occupations) params = params.set('occupations', occupations);
    if (joined) params = params.set('joined', joined);
    if (lastVisit) params = params.set('lastVisit', lastVisit);
    return params;
  }

  /** One page of members, filtered and sorted by the API. */
  getMembersPage({ offset, limit, sortBy, order, ...filters }: MemberPageQuery) {
    let params = new HttpParams().set('offset', offset).set('limit', limit);
    params = this.filterParams(params, filters);
    if (sortBy) params = params.set('sortBy', sortBy);
    if (order) params = params.set('order', order);
    return this.http.get<HttpResult<Member[]>>(`${this.URL}/members`, { params });
  }

  /** The counts of the tabs and of the filter options for this search and these filters. */
  getMemberCounts(filters: MemberFilterQuery) {
    return this.http.get<HttpResult<MemberCounts>>(`${this.URL}/members/counts`, {
      params: this.filterParams(new HttpParams(), filters),
    });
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

  updateMember(member: Member, photo?: File | null, removePhoto = false, clearCardPrinted = false) {
    return this.http
      .put<
        HttpResult<Member>
      >(`${this.URL}/members/${member.registrationNumber}`, this.toFormData(member, photo, removePhoto, clearCardPrinted))
      .pipe(tap(() => this.invalidateMembers()));
  }

  /** Records that the cards of these members are printed now. */
  markCardsPrinted(registrationNumbers: number[]) {
    return this.http
      .post<HttpResult<CardPrintResult>>(`${this.URL}/members/card-prints`, {
        registrationNumbers,
      })
      .pipe(tap(() => this.invalidateMembers()));
  }

  deleteMember(registrationNumber: number) {
    return this.http.delete<HttpResult<null>>(`${this.URL}/members/${registrationNumber}`);
  }

  private toFormData(
    member: Member,
    photo?: File | null,
    removePhoto = false,
    clearCardPrinted = false,
  ): FormData {
    const formData = new FormData();
    // The API only accepts an empty cardPrintedAt: printing sets it, never a form.
    const excluded = new Set([
      'registrationNumber',
      'profileImage',
      'createdAt',
      'updatedAt',
      'cardPrintedAt',
    ]);
    for (const [key, value] of Object.entries(member)) {
      if (excluded.has(key)) continue;
      formData.append(key, value == null ? '' : String(value));
    }
    if (photo) formData.append('photo', photo, photo.name);
    if (removePhoto) formData.append('removeProfileImage', 'true');
    if (clearCardPrinted) formData.append('cardPrintedAt', '');
    return formData;
  }
}
