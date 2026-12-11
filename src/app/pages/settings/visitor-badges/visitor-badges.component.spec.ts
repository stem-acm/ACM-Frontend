import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { TranslateService } from '@ngx-translate/core';
import dayjs from 'dayjs';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { VisitorBadge } from '@/app/interfaces/visitor-badge';
import { VisitorBadgesComponent } from './visitor-badges.component';

describe('VisitorBadgesComponent (#138)', () => {
  let fixture: ComponentFixture<VisitorBadgesComponent>;
  let component: VisitorBadgesComponent;
  let http: HttpTestingController;

  const today = dayjs().hour(9).minute(42).second(0).millisecond(0);
  const badges: VisitorBadge[] = [
    {
      id: 1,
      label: 'Visitor 01',
      isActive: true,
      lastCheckinAt: today.toISOString(),
      checkinCount: 4,
    },
    {
      id: 4,
      label: 'School group A',
      isActive: false,
      lastCheckinAt: '2026-11-28T10:05:00',
      checkinCount: 1,
    },
    { id: 5, label: 'Visitor 05', isActive: true, lastCheckinAt: null, checkinCount: 0 },
  ];
  const element = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(element().querySelectorAll<HTMLElement>('tbody tr'));
  const button = (root: HTMLElement, label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      item => item.textContent?.trim() === label,
    )!;
  const listRequest = () => http.expectOne(request => request.url.endsWith('/visitor-badges'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VisitorBadgesComponent],
      providers: unitTestProviders,
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(VisitorBadgesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    listRequest().flush({ success: true, message: '', data: badges.map(b => ({ ...b })) });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lists the number, label, status, last use and actions of each badge', () => {
    const [first, inactive, unused] = rows();
    const cells = (row: HTMLElement) =>
      Array.from(row.querySelectorAll('th, td')).map(cell => cell.textContent?.trim());
    expect(cells(first).slice(1, 5)).toEqual([
      '01',
      'Visitor 01',
      'visitors.badges.active',
      'visitors.badges.today',
    ]);
    expect(cells(inactive).slice(1, 5)).toEqual([
      '04',
      'School group A',
      'visitors.badges.inactive',
      '28 Nov 2026, 10:05',
    ]);
    expect(cells(unused)[4]).toBe('visitors.badges.neverUsed');
    expect(button(first, 'visitors.badges.deactivate')).toBeTruthy();
    expect(button(inactive, 'visitors.badges.reactivate')).toBeTruthy();
    expect(element().querySelector('.vb-rule')).toBeNull();
  });

  it('shows the month of the last use in the language of the user', () => {
    TestBed.inject(TranslateService).use('fr');
    fixture.detectChanges();
    expect(component.lastUse(component.badges[1])).toBe('28 nov. 2026, 10:05');
    TestBed.inject(TranslateService).use('en');
    expect(component.lastUse(component.badges[1])).toBe('28 Nov 2026, 10:05');
  });

  it('announces the number that the API gives, not the highest number + 1', async () => {
    // The newest badges were deleted: the highest number is 5 and the next badge gets 18.
    component.load();
    listRequest().flush({ success: true, message: '', data: badges, nextNumber: 18 });
    fixture.detectChanges();
    button(element(), 'visitors.badges.add').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.labelForm?.number).toBe('18');
  });

  it('disables Delete on a badge that has check-ins, with the reason as its title', () => {
    const [used, , unused] = rows();
    const usedDelete = button(used, 'buttons.delete');
    expect(usedDelete.disabled).toBeTrue();
    expect(usedDelete.getAttribute('title')).toBe('visitors.badges.deleteDisabled');
    const unusedDelete = button(unused, 'buttons.delete');
    expect(unusedDelete.disabled).toBeFalse();
    expect(unusedDelete.getAttribute('title')).toBeNull();
  });

  it('adds a badge in a modal, prefilled with the next number', async () => {
    button(element(), 'visitors.badges.add').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const dialog = element().querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('h2')?.textContent).toContain('visitors.badges.addTitle');
    expect(component.labelForm).toEqual({
      badge: null,
      number: '06',
      label: 'visitors.badges.defaultLabel',
    });
    expect(dialog.querySelector('#visitor-badge-label-hint')?.textContent).toContain(
      'visitors.badges.numberHint',
    );

    component.labelForm!.label = '  Visitor 06 ';
    component.saveLabel();
    const create = http.expectOne(
      request => request.url.endsWith('/visitor-badges') && request.method === 'POST',
    );
    expect(create.request.body).toEqual({ label: 'Visitor 06' });
    create.flush({
      success: true,
      message: '',
      data: { id: 6, label: 'Visitor 06', isActive: true },
    });
    listRequest().flush({ success: true, message: '', data: badges });
    fixture.detectChanges();
    expect(component.labelForm).toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain(
      'visitors.badges.created',
    );
  });

  it('refuses an empty label and shows a label taken by another badge', () => {
    component.openAdd();
    component.labelForm!.label = '   ';
    component.saveLabel();
    http.expectNone(request => request.method === 'POST');
    fixture.detectChanges();
    expect(element().querySelector('.vb-field-error')?.textContent).toContain(
      'visitors.badges.errors.labelRequired',
    );

    component.labelForm!.label = 'Visitor 01';
    component.saveLabel();
    http
      .expectOne(request => request.method === 'POST')
      .flush(
        { success: false, message: 'A visitor badge already has this label', data: null },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(component.labelForm).not.toBeNull();
    expect(component.labelError).toBe('visitors.badges.errors.labelTaken');
  });

  it('renames a badge in the same modal', () => {
    button(rows()[2], 'visitors.badges.rename').click();
    fixture.detectChanges();
    expect(component.labelForm?.label).toBe('Visitor 05');
    expect(component.labelForm?.number).toBe('05');
    component.labelForm!.label = 'School group B';
    component.saveLabel();
    const update = http.expectOne(request => request.url.endsWith('/visitor-badges/5'));
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ label: 'School group B' });
    update.flush({ success: true, message: '', data: { id: 5, label: 'School group B' } });
    listRequest().flush({ success: true, message: '', data: badges });
  });

  it('deactivates and reactivates a badge', () => {
    button(rows()[0], 'visitors.badges.deactivate').click();
    const update = http.expectOne(request => request.url.endsWith('/visitor-badges/1'));
    expect(update.request.body).toEqual({ isActive: false });
    update.flush({ success: true, message: '', data: { ...badges[0], isActive: false } });
    fixture.detectChanges();
    expect(rows()[0].querySelector('.vb-status')?.textContent?.trim()).toBe(
      'visitors.badges.inactive',
    );
    expect(button(rows()[0], 'visitors.badges.reactivate')).toBeTruthy();
  });

  it('deletes a badge without check-ins after a confirmation', () => {
    button(rows()[2], 'buttons.delete').click();
    fixture.detectChanges();
    const dialog = element().querySelector<HTMLElement>('[role="alertdialog"]')!;
    expect(dialog.querySelector('h2')?.textContent).toContain('visitors.badges.deleteTitle');
    expect(dialog.textContent).toContain('visitors.badges.deleteText');
    expect(button(dialog, 'buttons.cancel')).toBeTruthy();

    button(dialog, 'visitors.badges.deletePermanently').click();
    const remove = http.expectOne(request => request.url.endsWith('/visitor-badges/5'));
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, message: '', data: null });
    listRequest().flush({ success: true, message: '', data: badges.slice(0, 2) });
    fixture.detectChanges();
    expect(element().querySelector('[role="alertdialog"]')).toBeNull();
    expect(rows().length).toBe(2);
  });

  it('shows the reason and reloads the list when the API refuses the deletion', () => {
    component.askDelete(component.badges[2]);
    component.confirmDelete();
    http
      .expectOne(request => request.method === 'DELETE')
      .flush(
        { success: false, message: 'This visitor badge has check-ins', data: null },
        { status: 409, statusText: 'Conflict' },
      );
    listRequest().flush({
      success: true,
      message: '',
      data: badges.map(b => (b.id === 5 ? { ...b, checkinCount: 1 } : b)),
    });
    fixture.detectChanges();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'visitors.badges.errors.hasCheckins',
    );
    expect(button(rows()[2], 'buttons.delete').disabled).toBeTrue();
  });

  it('prints one badge or the selection', () => {
    const printSelection = element().querySelector<HTMLButtonElement>(
      '[data-testid="print-selection"]',
    )!;
    expect(printSelection.disabled).toBeTrue();

    const checks = () => element().querySelectorAll<HTMLInputElement>('tbody input[type=checkbox]');
    checks()[0].click();
    checks()[2].click();
    fixture.detectChanges();
    expect(component.selected.size).toBe(2);
    expect(printSelection.disabled).toBeFalse();

    printSelection.click();
    fixture.detectChanges();
    expect(component.printBadges.map(badge => badge.id)).toEqual([1, 5]);
    const viewer = element().querySelector('app-visitor-badge-viewer')!;
    expect(viewer.querySelectorAll('app-visitor-badge-card').length).toBe(2);
    const qr = http.match(request => request.url.includes('/qr-code'));
    expect(qr.map(request => request.request.url)).toEqual([
      '/api/visitor-badges/1/qr-code',
      '/api/visitor-badges/5/qr-code',
    ]);
    qr.forEach(request =>
      request.flush({ success: true, message: '', data: { visitorBadgeId: 1, signature: 's' } }),
    );
    fixture.detectChanges();
    const front = viewer.querySelector('[data-testid="visitor-badge-front"]')!;
    expect(front.textContent).toContain('AMERICAN CORNER MAHAJANGA');
    expect(front.textContent).toContain('visitors.card.word');
    expect(front.textContent).toContain('Visitor 01');
    expect(viewer.querySelector('[data-testid="visitor-badge-back"]')?.textContent).toContain(
      'N° 01',
    );

    component.closePrint();
    component.print(component.badges[1]);
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/visitor-badges/4/qr-code'));
    expect(component.printBadges.map(badge => badge.id)).toEqual([4]);
  });

  it('selects and unselects all the badges', () => {
    component.toggleAll();
    expect(component.selected.size).toBe(3);
    expect(component.allSelected).toBeTrue();
    component.toggleAll();
    expect(component.selected.size).toBe(0);
  });
});
