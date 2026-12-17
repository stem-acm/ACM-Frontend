import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AppComponent } from '@/app/app.component';
import dayjs from 'dayjs';

import { MemberCardDetailComponent } from './member-card-detail.component';

describe('MemberCardDetailComponent', () => {
  let component: MemberCardDetailComponent;
  let fixture: ComponentFixture<MemberCardDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MemberCardDetailComponent, TranslateModule.forRoot()],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppComponent, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MemberCardDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a not-found state without member actions for an unknown member', () => {
    fixture.componentRef.setInput('member', {
      registrationNumber: 999999999,
      firstName: '',
      lastName: '',
      title: '',
      gender: '',
      birthDate: '',
      birthPlace: '',
      address: '',
      occupation: 'unemployed',
      phoneNumber: '',
      studyOrWorkPlace: '',
      joinDate: '',
      profileImage: 'user.png',
      cardPrintedAt: '2026-11-30T10:00:00.000Z',
    });
    fixture.componentRef.setInput('notFound', true);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-text-description')).not.toBeNull();
    expect(element.querySelector('dl')).toBeNull();
    expect(element.querySelector('[zType="destructive"]')).toBeNull();
    expect(element.querySelector('[routerLink="/members"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="card-printed-sign"]')).toBeNull();
  });

  it('checks the volunteer status when the volunteers arrive before the member', () => {
    const http = TestBed.inject(HttpTestingController);
    const volunteersRequest = http.expectOne(request => request.url.includes('/volunteers'));
    expect(() =>
      volunteersRequest.flush({ success: true, data: [{ registrationNumber: 42 }] }),
    ).not.toThrow();
    expect(component.isVolunteer).toBeFalse();

    fixture.componentRef.setInput('member', { registrationNumber: 42, firstName: 'Late' });
    fixture.detectChanges();

    expect(component.isVolunteer).toBeTrue();
  });

  it('shows the printed sign of a printed card only', () => {
    const sign = () => fixture.nativeElement.querySelector('[data-testid="card-printed-sign"]');
    fixture.componentRef.setInput('member', {
      registrationNumber: 7,
      firstName: 'Ada',
      lastName: 'Lovelace',
      cardPrintedAt: '2026-11-30T10:00:00.000Z',
    });
    fixture.detectChanges();
    expect(sign()).not.toBeNull();

    fixture.componentRef.setInput('member', {
      registrationNumber: 8,
      firstName: 'Bob',
      lastName: 'Martin',
      cardPrintedAt: null,
    });
    fixture.detectChanges();
    expect(sign()).toBeNull();
  });

  it('shows the age below the name and leaves it out of the birth date', () => {
    const birthDate = dayjs().subtract(11, 'year').subtract(1, 'day').format('YYYY-MM-DD');
    fixture.componentRef.setInput('member', {
      registrationNumber: 9,
      firstName: 'Linah',
      lastName: 'Fitahiana',
      birthDate,
      birthPlace: 'mahajanga',
    });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const age = element.querySelector('[data-testid="member-age"]');
    expect(age?.textContent).toContain('common.age.other');
    expect(element.querySelector('app-title')?.nextElementSibling).toBe(age);
    expect(element.querySelector('dl')?.textContent).not.toContain('yrs');
    expect(component.getAge(birthDate)).toBe(11);
  });

  it('shows no age when the birth date is missing', () => {
    fixture.componentRef.setInput('member', {
      registrationNumber: 10,
      firstName: 'Nobirth',
      birthDate: null,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="member-age"]')).toBeNull();
  });
});
