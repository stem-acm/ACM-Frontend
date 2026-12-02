import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AppComponent } from '@/app/app.component';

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
});
