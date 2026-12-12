import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@/app/services/auth.service';
import { defaultCheckinSchedule } from '@/testing/checkin-schedule';
import { AppSettingsService } from '@/app/services/app-settings.service';
import { SettingsComponent } from './settings.component';

/** Answers the requests of the General tab: the check-in hours and the time zone. */
function flushGeneral(http: HttpTestingController, timezone = 'Indian/Antananarivo'): void {
  http
    .expectOne(request => request.url.endsWith('/settings/checkin-schedule'))
    .flush({ success: true, data: defaultCheckinSchedule() });
  // Both cards read the time zone: the check-in card for its hint, the time zone card to edit it.
  const reads = http.match(request => request.url.endsWith('/settings/timezone'));
  expect(reads.length).toBe(2);
  reads.forEach(read => read.flush({ success: true, data: { timezone } }));
}

describe('SettingsComponent', () => {
  it('keeps changes across role tabs and warns before leaving until they are saved', async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { user: { id: 1, role: 'admin' }, can: () => false } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    const component = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http
      .expectOne(request => request.url.endsWith('/settings/roles'))
      .flush({
        success: true,
        data: [
          { role: 'intern', active: true, permissions: { 'members.view': false } },
          { role: 'volunteer', active: true, permissions: { 'members.view': false } },
        ],
      });
    http
      .expectOne(request => request.url.endsWith('/settings/users'))
      .flush({
        success: true,
        data: [],
      });
    flushGeneral(http);
    fixture.detectChanges();

    component.policies[0].permissions['members.view'] = true;
    // The badge check of the mobile app is a check-in permission without dependency rules.
    expect(
      component.groups.find(group => group.label === 'access.groups.checkins')!.features,
    ).toContain(['checkins.verify', 'access.actions.verify']);
    component.policies[0].permissions['checkins.verify'] = true;
    component.featureChanged(component.policies[0], 'checkins.verify');
    expect(component.policies[0].permissions).toEqual({
      'members.view': true,
      'checkins.verify': true,
    });
    component.selectedRole = 'volunteer';
    expect(component.isRoleDirty('intern')).toBeTrue();
    expect(component.policies[0].permissions['members.view']).toBeTrue();

    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    expect(component.canLeave()).toBeFalse();
    expect(confirm).toHaveBeenCalled();

    component.selectedRole = 'intern';
    component.savePolicy();
    const save = http.expectOne(request => request.url.endsWith('/settings/roles/intern'));
    expect(save.request.body.permissions['checkins.verify']).toBeTrue();
    save.flush({
      success: true,
      data: {
        role: 'intern',
        active: true,
        permissions: { 'members.view': true, 'checkins.verify': true },
      },
    });

    expect(component.isRoleDirty('intern')).toBeFalse();
    expect(component.canLeave()).toBeTrue();
    http.verify();
  });

  it('opens on General, then shows the audit log in its own tab and keeps the unsaved role changes', async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { user: { id: 1, role: 'admin' }, can: () => false } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    const component = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http
      .expectOne(request => request.url.endsWith('/settings/roles'))
      .flush({
        success: true,
        data: [{ role: 'intern', active: true, permissions: { 'members.view': false } }],
      });
    http
      .expectOne(request => request.url.endsWith('/settings/users'))
      .flush({
        success: true,
        data: [
          { id: 7, username: 'fanja', email: 'fanja@test.local', role: 'intern', active: true },
        ],
      });
    flushGeneral(http);
    fixture.detectChanges();

    // The tabs: General first, then the roles and accounts, then the audit log.
    const tabs = element.querySelectorAll<HTMLButtonElement>('.access-page-tabs button');
    expect(Array.from(tabs).map(tab => tab.textContent?.trim())).toEqual([
      'auditLog.tabs.general',
      'auditLog.tabs.access',
      'auditLog.tabs.logs',
    ]);
    expect(component.pageTab).toBe('general');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(element.querySelector('.access-groups')).toBeNull();
    // No audit log, no request for it.
    expect(element.querySelector('app-audit-log')).toBeNull();
    http.expectNone(request => request.url.endsWith('/settings/logs'));

    tabs[1].click();
    fixture.detectChanges();
    expect(component.pageTab).toBe('access');
    expect(element.querySelector('.access-groups')).not.toBeNull();
    component.policies[0].permissions['members.view'] = true;

    tabs[2].click();
    fixture.detectChanges();

    expect(component.pageTab).toBe('logs');
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
    expect(element.querySelector('app-audit-log')).not.toBeNull();
    const logs = http.expectOne(request => request.url.endsWith('/settings/logs'));
    expect(logs.request.params.get('limit')).toBe('25');
    logs.flush({ success: true, data: [] });
    fixture.detectChanges();

    // The audit log gets the accounts of the page for its "Done by" filter.
    const actors = element.querySelectorAll('select[name="audit-actor"] option');
    expect(actors.length).toBe(2);
    expect(actors[1].textContent).toContain('fanja');

    tabs[1].click();
    fixture.detectChanges();

    expect(element.querySelector('app-audit-log')).toBeNull();
    expect(component.isRoleDirty('intern')).toBeTrue();
    http.verify();
  });

  it('shows the check-in hours above the time zone in General and keeps their edits across tabs', async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { user: { id: 1, role: 'admin' }, can: () => false } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    const component = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne(request => request.url.endsWith('/settings/roles'))
      .flush({
        success: true,
        data: [{ role: 'intern', active: true, permissions: { 'members.view': false } }],
      });
    http
      .expectOne(request => request.url.endsWith('/settings/users'))
      .flush({
        success: true,
        data: [],
      });
    flushGeneral(http);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const general = element.querySelector<HTMLElement>('.settings-general')!;
    expect(Array.from(general.children).map(child => child.tagName.toLowerCase())).toEqual([
      'app-checkin-schedule',
      'app-general-settings',
    ]);

    const tabs = element.querySelectorAll<HTMLButtonElement>('.access-page-tabs button');
    const sunday = element.querySelector<HTMLInputElement>(
      '.checkin-day[data-day="sunday"] input[type="checkbox"]',
    )!;
    sunday.click();
    fixture.detectChanges();
    expect(component.checkinDirty).toBeTrue();
    expect(component.hasUnsavedChanges).toBeTrue();
    expect(tabs[0].querySelector('.access-unsaved-dot')).not.toBeNull();

    // Away and back: the cards stay mounted (hidden) and are not requested again.
    tabs[1].click();
    fixture.detectChanges();
    expect(general.hidden).toBeTrue();
    expect(element.querySelector('.access-groups')).not.toBeNull();
    tabs[0].click();
    fixture.detectChanges();
    expect(general.hidden).toBeFalse();
    http.expectNone(request => request.url.endsWith('/settings/checkin-schedule'));
    http.expectNone(request => request.url.endsWith('/settings/timezone'));
    expect(
      element.querySelector<HTMLInputElement>(
        '.checkin-day[data-day="sunday"] input[type="checkbox"]',
      )!.checked,
    ).toBeFalse();

    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    expect(component.canLeave()).toBeFalse();
    expect(confirm).toHaveBeenCalled();
    http.verify();
  });

  it('keeps the time zone edits across tabs and shares the saved time zone with the check-in hours', async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
      providers: [
        { provide: AuthService, useValue: { user: { id: 1, role: 'admin' }, can: () => false } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    const component = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne(request => request.url.endsWith('/settings/roles'))
      .flush({ success: true, data: [] });
    http
      .expectOne(request => request.url.endsWith('/settings/users'))
      .flush({ success: true, data: [] });
    flushGeneral(http);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const tabs = element.querySelectorAll<HTMLButtonElement>('.access-page-tabs button');
    const input = () =>
      element.querySelector<HTMLInputElement>('app-general-settings input[name="timezone"]')!;
    expect(input().value).toBe('Indian/Antananarivo');
    input().value = 'UTC';
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.generalDirty).toBeTrue();
    expect(component.hasUnsavedChanges).toBeTrue();
    expect(tabs[0].querySelector('.access-unsaved-dot')).not.toBeNull();

    // Away and back: the card stays mounted (hidden) and is not requested again.
    tabs[1].click();
    fixture.detectChanges();
    const general = element.querySelector<HTMLElement>('.settings-general')!;
    expect(general.hidden).toBeTrue();
    tabs[0].click();
    fixture.detectChanges();
    expect(general.hidden).toBeFalse();
    http.expectNone(request => request.url.endsWith('/settings/timezone'));
    expect(input().value).toBe('UTC');

    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    expect(component.canLeave()).toBeFalse();
    expect(confirm).toHaveBeenCalled();

    // Save: the check-in hours card above shows the saved time zone.
    element
      .querySelectorAll<HTMLButtonElement>(
        'app-general-settings .general-settings-actions button',
      )[1]
      .click();
    const save = http.expectOne(request => request.url.endsWith('/settings/timezone'));
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ timezone: 'UTC' });
    save.flush({ success: true, data: { timezone: 'UTC' } });
    fixture.detectChanges();
    expect(component.generalDirty).toBeFalse();
    expect(component.hasUnsavedChanges).toBeFalse();
    expect(TestBed.inject(AppSettingsService).timezone()).toBe('UTC');
    http.verify();
  });

  it('shows the Visitor badges tab between Access and Logs with visitors.badges (#138)', async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: { id: 1, role: 'admin' },
            can: (feature: string) => feature === 'visitors.badges',
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SettingsComponent);
    const component = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne(request => request.url.endsWith('/settings/roles'))
      .flush({ success: true, data: [] });
    http
      .expectOne(request => request.url.endsWith('/settings/users'))
      .flush({ success: true, data: [] });
    flushGeneral(http);
    fixture.detectChanges();

    const tabs = element.querySelectorAll<HTMLButtonElement>('.access-page-tabs button');
    expect(Array.from(tabs).map(tab => tab.textContent?.trim())).toEqual([
      'auditLog.tabs.general',
      'auditLog.tabs.access',
      'visitors.badges.tab',
      'auditLog.tabs.logs',
    ]);
    // No list of badges before the tab is open.
    http.expectNone(request => request.url.endsWith('/visitor-badges'));

    tabs[2].click();
    fixture.detectChanges();
    expect(component.pageTab).toBe('badges');
    expect(element.querySelector('app-visitor-badges')).not.toBeNull();
    http
      .expectOne(request => request.url.endsWith('/visitor-badges'))
      .flush({ success: true, data: [] });

    // The Access tab lists the new feature.
    expect(component.groups.flatMap(group => group.features.map(([feature]) => feature))).toContain(
      'visitors.badges',
    );
    http.verify();
  });

  describe('Member column of the accounts', () => {
    const hery = { registrationNumber: 152, firstName: 'Hery', lastName: 'Zo', photoUrl: null };
    const users = () => [
      { id: 3, username: 'rebecca', email: 'r@test.local', role: 'volunteer', active: true },
      {
        id: 4,
        username: 'hery',
        email: 'h@test.local',
        role: 'intern',
        active: true,
        member: hery,
      },
      { id: 5, username: 'fanja', email: 'f@test.local', role: 'intern', active: true },
    ];
    /** A member as GET /api/members returns it (the fields the picker reads). */
    const member = (registrationNumber: number, firstName: string, lastName: string | null) => ({
      registrationNumber,
      firstName,
      lastName,
      profileImage: null,
    });

    let fixture: ComponentFixture<SettingsComponent>;
    let element: HTMLElement;
    let http: HttpTestingController;

    /** The texts of the new column, as in `en.json`. */
    const texts = {
      column: 'Member',
      link: 'Link a member',
      number: 'Member #{{number}}',
      numberWas: 'Member #{{number}} · was #{{previous}}',
      change: 'Change member',
      remove: 'Remove link',
      notSaved: 'Not saved',
      removedNotSaved: 'Link removed · not saved',
      undo: 'Undo',
      pickerTitle: 'Link a member to {{username}}',
      linkedTo: 'Linked to {{username}}',
    };

    const text = (node: Element | null | undefined) =>
      (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const row = (username: string) =>
      Array.from(element.querySelectorAll<HTMLTableRowElement>('.access-table tbody tr')).find(
        tr => text(tr.cells[0]) === username,
      )!;
    /** The Member cell: the fourth one, between Role and Status. */
    const cell = (username: string) => row(username).cells[3];
    const button = (username: string, label: string) =>
      cell(username).querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    const picker = () => element.querySelector<HTMLElement>('.member-picker');
    const options = () =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('.member-picker-option'));
    const save = (username: string) => {
      const buttons = row(username).querySelectorAll<HTMLButtonElement>('button');
      buttons[buttons.length - 1].click();
      return http.expectOne(request => request.method === 'PUT');
    };

    /** Types in the search field of the picker, waits for the debounce and answers the API. */
    function search(value: string, results: unknown[]): void {
      const input = picker()!.querySelector<HTMLInputElement>('input[type="search"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      tick(300);
      const request = http.expectOne(
        candidate => candidate.url.endsWith('/members') && candidate.method === 'GET',
      );
      expect(request.request.params.get('search')).toBe(value);
      request.flush({ success: true, data: results });
      fixture.detectChanges();
    }

    /** Opens the picker of an unlinked account and selects a member. */
    function link(username: string, registrationNumber: number, firstName: string): void {
      cell(username).querySelector<HTMLButtonElement>('.member-link-add')!.click();
      fixture.detectChanges();
      search(firstName, [member(registrationNumber, firstName, 'Tata')]);
      options()[0].click();
      fixture.detectChanges();
    }

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [SettingsComponent, HttpClientTestingModule, TranslateModule.forRoot()],
        providers: [
          { provide: AuthService, useValue: { user: { id: 1, role: 'admin' }, can: () => false } },
        ],
      }).compileComponents();
      const translate = TestBed.inject(TranslateService);
      translate.setTranslation('en', { access: { memberLink: texts } });
      translate.use('en');

      fixture = TestBed.createComponent(SettingsComponent);
      element = fixture.nativeElement;
      http = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      http
        .expectOne(request => request.url.endsWith('/settings/roles'))
        .flush({ success: true, data: [] });
      http
        .expectOne(request => request.url.endsWith('/settings/users'))
        .flush({ success: true, data: users() });
      flushGeneral(http);
      fixture.componentInstance.pageTab = 'access';
      fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('is between Role and Status and shows an account with no link and a linked account', () => {
      const heads = Array.from(element.querySelectorAll('.access-table thead th')).map(text);
      expect(heads.slice(2)).toEqual(['forms.role', 'Member', 'access.status', 'access.action']);

      // Not linked: one control that opens the picker.
      const add = cell('rebecca').querySelector<HTMLButtonElement>('button.member-link-add')!;
      expect(text(add)).toBe('Link a member');
      expect(cell('rebecca').querySelectorAll('button').length).toBe(1);

      // Linked: the photo (default avatar here), the name in bold, the number, two icon buttons.
      const linked = cell('hery');
      expect(linked.querySelector('img')!.getAttribute('src')).toContain('user.png');
      expect(text(linked.querySelector('strong'))).toBe('Hery Zo');
      expect(text(linked.querySelector('.member-link-number'))).toBe('Member #152');
      expect(
        Array.from(linked.querySelectorAll('button')).map(item => item.getAttribute('aria-label')),
      ).toEqual(['Change member', 'Remove link']);
      expect(linked.querySelector('.member-link--pending')).toBeNull();
      expect(linked.querySelector('.member-link-tag')).toBeNull();
    });

    it('loads the photo of a linked member with the token of the user', () => {
      fixture.componentInstance.accounts[1].member = { ...hery, photoUrl: '/uploads/152.png' };
      fixture.detectChanges();
      const photo = http.expectOne(request => request.url.endsWith('/uploads/152.png'));
      expect(photo.request.responseType).toBe('blob');
      photo.flush(new Blob(['x'], { type: 'image/png' }));
      fixture.detectChanges();
      expect(cell('hery').querySelector('img')!.getAttribute('src')).toMatch(/^blob:/);
    });

    it('searches the members with a debounce and puts the selected member in "not saved"', fakeAsync(() => {
      cell('rebecca').querySelector<HTMLButtonElement>('.member-link-add')!.click();
      fixture.detectChanges();
      expect(text(picker()!.querySelector('h2'))).toBe('Link a member to rebecca');
      expect(picker()!.getAttribute('role')).toBe('dialog');

      // One request for the last value, after the debounce.
      const input = picker()!.querySelector<HTMLInputElement>('input[type="search"]')!;
      input.value = 'Re';
      input.dispatchEvent(new Event('input'));
      tick(200);
      http.expectNone(request => request.url.endsWith('/members'));
      search('87', [member(87, 'Rebecca', 'Tata'), member(187, 'Solo', null)]);

      // The name on the left, the number on the right.
      expect(options().map(option => text(option.querySelector('span')))).toEqual([
        'Rebecca Tata',
        'Solo',
      ]);
      expect(text(options()[1].querySelector('small'))).toBe('#187');
      expect(text(options()[0].querySelector('span'))).toBe('Rebecca Tata');
      expect(text(options()[0].querySelector('small'))).toBe('#87');

      options()[0].click();
      fixture.detectChanges();
      expect(picker()).toBeNull();
      const changed = cell('rebecca');
      expect(changed.querySelector('.member-link--pending')).not.toBeNull();
      expect(text(changed.querySelector('strong'))).toBe('Rebecca Tata');
      expect(text(changed.querySelector('.member-link-tag'))).toBe('Not saved');
      // The account had no link before: no "was".
      expect(text(changed.querySelector('.member-link-number'))).toBe('Member #87');
      expect(
        Array.from(changed.querySelectorAll('button')).map(item => item.getAttribute('aria-label')),
      ).toEqual(['Change member', 'Remove link']);
      // Nothing is sent before Save.
      http.expectNone(request => request.method === 'PUT');
    }));

    it('shows the previous member of a changed link', fakeAsync(() => {
      button('hery', 'Change member').click();
      fixture.detectChanges();
      expect(text(picker()!.querySelector('h2'))).toBe('Link a member to hery');
      search('Rebecca', [member(87, 'Rebecca', 'Tata')]);
      options()[0].click();
      fixture.detectChanges();

      const changed = cell('hery');
      expect(changed.querySelector('.member-link--pending')).not.toBeNull();
      expect(text(changed.querySelector('strong'))).toBe('Rebecca Tata');
      expect(text(changed.querySelector('.member-link-tag'))).toBe('Not saved');
      expect(text(changed.querySelector('.member-link-number'))).toBe('Member #87 · was #152');
    }));

    it('greys out a member linked to another account and does not select it', fakeAsync(() => {
      cell('rebecca').querySelector<HTMLButtonElement>('.member-link-add')!.click();
      fixture.detectChanges();
      search('e', [member(152, 'Hery', 'Zo'), member(87, 'Rebecca', 'Tata')]);

      const [taken, free] = options();
      expect(text(taken.querySelector('span'))).toBe('Hery Zo');
      expect(text(taken.querySelector('small'))).toBe('Linked to hery');
      expect(taken.disabled).toBeTrue();
      expect(free.disabled).toBeFalse();
      taken.click();
      fixture.componentInstance.selectMember(member(152, 'Hery', 'Zo') as never);
      fixture.detectChanges();
      expect(picker()).not.toBeNull();
      expect(fixture.componentInstance.linkState(fixture.componentInstance.accounts[0])).toBe(
        'none',
      );

      // The member of the account itself is not "linked to another account".
      fixture.componentInstance.closePicker();
      fixture.detectChanges();
      button('hery', 'Change member').click();
      fixture.detectChanges();
      search('Hery', [member(152, 'Hery', 'Zo')]);
      expect(text(options()[0].querySelector('small'))).toBe('#152');
      expect(options()[0].disabled).toBeFalse();
    }));

    it('closes the picker with no change on Escape and on a press outside', fakeAsync(() => {
      const open = () => {
        cell('rebecca').querySelector<HTMLButtonElement>('.member-link-add')!.click();
        fixture.detectChanges();
        search('Rebecca', [member(87, 'Rebecca', 'Tata')]);
      };

      open();
      // A press inside the panel keeps it open.
      picker()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      fixture.detectChanges();
      expect(picker()).not.toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(picker()).toBeNull();
      expect(text(cell('rebecca'))).toBe('Link a member');

      open();
      element
        .querySelector('.acm-entry-modal')!
        .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      fixture.detectChanges();
      expect(picker()).toBeNull();
      expect(text(cell('rebecca'))).toBe('Link a member');
      http.expectNone(request => request.method === 'PUT');
    }));

    it('shows a removed link struck through until it is saved, and Undo restores it', () => {
      button('hery', 'Remove link').click();
      fixture.detectChanges();

      const removed = cell('hery');
      expect(removed.querySelector('.member-link--pending')).not.toBeNull();
      expect(text(removed.querySelector('s'))).toBe('Member #152 Hery Zo');
      expect(text(removed.querySelector('.member-link-tag'))).toBe('Link removed · not saved');
      expect(removed.querySelector('img')).toBeNull();
      expect(
        Array.from(removed.querySelectorAll('button')).map(item => item.getAttribute('aria-label')),
      ).toEqual(['Undo']);

      button('hery', 'Undo').click();
      fixture.detectChanges();
      expect(cell('hery').querySelector('.member-link--pending')).toBeNull();
      expect(cell('hery').querySelector('s')).toBeNull();
      expect(text(cell('hery').querySelector('strong'))).toBe('Hery Zo');
      expect(text(cell('hery').querySelector('.member-link-number'))).toBe('Member #152');
    });

    it('saves a new link with the role and the status and shows the member of the answer', fakeAsync(() => {
      link('rebecca', 87, 'Rebecca');
      const request = save('rebecca');
      expect(request.request.url).toMatch(/\/settings\/users\/3$/);
      expect(request.request.body).toEqual({ role: 'volunteer', active: true, memberId: 87 });
      request.flush({
        success: true,
        data: {
          ...users()[0],
          member: {
            registrationNumber: 87,
            firstName: 'Rebecca',
            lastName: 'Tata',
            photoUrl: null,
          },
        },
      });
      fixture.detectChanges();

      const saved = cell('rebecca');
      expect(saved.querySelector('.member-link--pending')).toBeNull();
      expect(saved.querySelector('.member-link-tag')).toBeNull();
      expect(text(saved.querySelector('strong'))).toBe('Rebecca Tata');
      expect(text(saved.querySelector('.member-link-number'))).toBe('Member #87');
      expect(text(element.querySelector('.access-notice'))).toBe('access.saved');
    }));

    it('saves a removed link with a null member and keeps the link of an unchanged account', () => {
      // No change of the link: the saved member goes with the role and the status.
      const unchanged = save('hery');
      expect(unchanged.request.body).toEqual({ role: 'intern', active: true, memberId: 152 });
      unchanged.flush({ success: true, data: users()[1] });
      const unlinked = save('fanja');
      expect(unlinked.request.body).toEqual({ role: 'intern', active: true, memberId: null });
      unlinked.flush({ success: true, data: { ...users()[2], member: null } });

      button('hery', 'Remove link').click();
      fixture.detectChanges();
      const request = save('hery');
      expect(request.request.body).toEqual({ role: 'intern', active: true, memberId: null });
      request.flush({ success: true, data: { ...users()[1], member: null } });
      fixture.detectChanges();
      expect(text(cell('hery'))).toBe('Link a member');
    });

    for (const failure of [
      { status: 404, message: 'Member not found' },
      { status: 409, message: 'Member already linked to another account' },
    ]) {
      it(`shows the message of a ${failure.status} and keeps the link that is not saved`, fakeAsync(() => {
        link('rebecca', 87, 'Rebecca');
        save('rebecca').flush(
          { success: false, message: failure.message, data: null },
          { status: failure.status, statusText: 'Error' },
        );
        // The row shows its errors as before: the message, then the list is read again.
        http
          .expectOne(request => request.url.endsWith('/settings/users'))
          .flush({ success: true, data: users() });
        fixture.detectChanges();

        expect(text(element.querySelector('.access-error'))).toBe(failure.message);
        const pending = cell('rebecca');
        expect(pending.querySelector('.member-link--pending')).not.toBeNull();
        expect(text(pending.querySelector('strong'))).toBe('Rebecca Tata');
        expect(text(pending.querySelector('.member-link-tag'))).toBe('Not saved');
      }));
    }
  });
});
