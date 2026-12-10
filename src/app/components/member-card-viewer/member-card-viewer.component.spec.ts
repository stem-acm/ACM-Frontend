import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { Observable, of, Subject, throwError } from 'rxjs';

import { Member } from '@/app/interfaces/member';
import { CardPrintResult, MemberService } from '@/app/services/member.service';
import { HttpResult } from '@/app/types/httpResult';
import { unitTestProviders } from '@/testing/unit-test-providers';

import { MemberCardViewerComponent } from './member-card-viewer.component';

const PRINTED_AT = '2026-12-01T10:00:00.000Z';

function marked(ids: number[]): Observable<HttpResult<CardPrintResult>> {
  return of({
    success: true,
    message: 'Cards marked as printed',
    data: { cardPrintedAt: PRINTED_AT, registrationNumbers: ids },
  } as HttpResult<CardPrintResult>);
}

describe('MemberCardViewerComponent', () => {
  let component: MemberCardViewerComponent;
  let fixture: ComponentFixture<MemberCardViewerComponent>;
  let markCardsPrinted: jasmine.Spy<(ids: number[]) => Observable<HttpResult<CardPrintResult>>>;

  beforeEach(async () => {
    markCardsPrinted = jasmine.createSpy('markCardsPrinted').and.callFake(marked);
    await TestBed.configureTestingModule({
      imports: [MemberCardViewerComponent, TranslateModule.forRoot()],
      providers: [
        ...unitTestProviders,
        {
          provide: MemberService,
          useValue: {
            markCardsPrinted,
            // The badges ask for their QR code.
            getQRCodeData: (registrationNumber: number) =>
              of({ success: true, message: '', data: { registrationNumber, signature: 'sig' } }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MemberCardViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const element = () => fixture.nativeElement as HTMLElement;
  const printButton = () =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find(
      button => button.textContent?.trim() === 'cards.viewer.print',
    )!;
  const modalButton = (text: string) =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('app-modal-alert button')).find(
      button => button.textContent?.trim() === text,
    );

  function show(members: Partial<Member>[]) {
    const list = members as Member[];
    fixture.componentRef.setInput('member', list);
    fixture.detectChanges();
    return list;
  }

  /** Replaces the print dialog: counts the calls, opens nothing. */
  function stubPrint() {
    return spyOn(component, 'openPDF').and.stub();
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('disables printing and records nothing when there are no cards', () => {
    expect(printButton().disabled).toBeTrue();
    const appendChild = spyOn(document.body, 'appendChild').and.callThrough();
    component.print();
    expect(markCardsPrinted).not.toHaveBeenCalled();
    expect(appendChild).not.toHaveBeenCalled();
  });

  it('keeps the print frame until Chrome finishes printing', async () => {
    const content = document.createElement('div');
    content.id = 'badgeSectionToPrint';
    document.body.appendChild(content);

    const appendChild = document.body.appendChild.bind(document.body);
    let frame: HTMLIFrameElement | undefined;
    let printSpy: jasmine.Spy | undefined;
    spyOn(document.body, 'appendChild').and.callFake(node => {
      const appended = appendChild(node);
      if (node instanceof HTMLIFrameElement) {
        frame = node;
        printSpy = spyOn(node.contentWindow!, 'print').and.stub();
        spyOn(node.contentWindow!, 'focus').and.stub();
      }
      return appended;
    });

    try {
      component.member = [{ registrationNumber: 1 } as Member];
      component.print();
      await Promise.resolve();

      expect(printSpy).toHaveBeenCalled();
      expect(frame?.isConnected).toBeTrue();
      expect(frame?.contentDocument?.querySelector('base')?.href).toBe(document.baseURI);

      frame?.contentWindow?.dispatchEvent(new Event('afterprint'));
      expect(frame?.isConnected).toBeFalse();
    } finally {
      frame?.remove();
      content.remove();
    }
  });

  it('records the print of a card that is not printed, then prints it', () => {
    const print = stubPrint();
    const [member] = show([{ registrationNumber: 4, firstName: 'Ada', cardPrintedAt: null }]);

    printButton().click();
    fixture.detectChanges();

    expect(markCardsPrinted).toHaveBeenCalledOnceWith([4]);
    expect(print).toHaveBeenCalledTimes(1);
    expect(member.cardPrintedAt).toBe(PRINTED_AT);
    expect(element().querySelector('app-modal-alert button')).toBeNull();
  });

  it('does not print and shows an error when the print cannot be recorded', () => {
    const print = stubPrint();
    markCardsPrinted.and.returnValue(throwError(() => new Error('offline')));
    const [member] = show([{ registrationNumber: 4, firstName: 'Ada' }]);

    printButton().click();
    fixture.detectChanges();

    expect(print).not.toHaveBeenCalled();
    expect(member.cardPrintedAt).toBeUndefined();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'cards.viewer.markFailed',
    );
    expect(printButton().disabled).toBeFalse();
  });

  it('does not print when the API answers without success', () => {
    const print = stubPrint();
    markCardsPrinted.and.returnValue(
      of({ success: false, message: 'no', data: null } as unknown as HttpResult<CardPrintResult>),
    );
    show([{ registrationNumber: 4, firstName: 'Ada' }]);

    printButton().click();
    fixture.detectChanges();

    expect(print).not.toHaveBeenCalled();
    expect(element().querySelector('[role="alert"]')).not.toBeNull();
  });

  it('warns before printing a card that is already printed, and Cancel does nothing', () => {
    const print = stubPrint();
    const [member] = show([
      { registrationNumber: 4, firstName: 'Ada', cardPrintedAt: '2026-11-01T10:00:00.000Z' },
    ]);

    printButton().click();
    fixture.detectChanges();

    expect(component.showReprintWarning).toBeTrue();
    expect(markCardsPrinted).not.toHaveBeenCalled();
    // Single card: the message names the member, no list.
    expect(element().querySelector('app-modal-alert ul')).toBeNull();

    modalButton('buttons.cancel')!.click();
    fixture.detectChanges();

    expect(component.showReprintWarning).toBeFalse();
    expect(markCardsPrinted).not.toHaveBeenCalled();
    expect(print).not.toHaveBeenCalled();
    expect(member.cardPrintedAt).toBe('2026-11-01T10:00:00.000Z');
  });

  it('records and prints after "Print anyway"', () => {
    const print = stubPrint();
    const [member] = show([
      { registrationNumber: 4, firstName: 'Ada', cardPrintedAt: '2026-11-01T10:00:00.000Z' },
    ]);

    printButton().click();
    fixture.detectChanges();
    modalButton('cards.reprint.confirm')!.click();
    fixture.detectChanges();

    expect(markCardsPrinted).toHaveBeenCalledOnceWith([4]);
    expect(print).toHaveBeenCalledTimes(1);
    expect(member.cardPrintedAt).toBe(PRINTED_AT);
    expect(component.showReprintWarning).toBeFalse();
  });

  it('lists only the already printed members of a bulk print', () => {
    stubPrint();
    show([
      { registrationNumber: 1, firstName: 'Ada', lastName: 'Lovelace', cardPrintedAt: PRINTED_AT },
      { registrationNumber: 2, firstName: 'Bob', lastName: 'Martin', cardPrintedAt: null },
      {
        registrationNumber: 3,
        firstName: 'Cleo',
        lastName: 'Rabe',
        cardPrintedAt: '2026-11-02T10:00:00.000Z',
      },
    ]);

    printButton().click();
    fixture.detectChanges();

    const items = Array.from(element().querySelectorAll('app-modal-alert li')).map(
      item => item.textContent ?? '',
    );
    expect(items.length).toBe(2);
    expect(items[0]).toContain('Ada Lovelace');
    expect(items[1]).toContain('Cleo Rabe');
    expect(component.reprintMessage).toBe('cards.reprint.bulk.other');
    expect(markCardsPrinted).not.toHaveBeenCalled();
  });

  it('warns again on a second print of the same cards', () => {
    const print = stubPrint();
    show([{ registrationNumber: 4, firstName: 'Ada' }]);

    printButton().click();
    fixture.detectChanges();
    expect(print).toHaveBeenCalledTimes(1);

    printButton().click();
    fixture.detectChanges();
    expect(component.showReprintWarning).toBeTrue();
    expect(markCardsPrinted).toHaveBeenCalledTimes(1);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('disables Print while the print is being recorded', () => {
    const print = stubPrint();
    const pending = new Subject<HttpResult<CardPrintResult>>();
    markCardsPrinted.and.returnValue(pending);
    show([{ registrationNumber: 4, firstName: 'Ada' }]);

    printButton().click();
    fixture.detectChanges();
    expect(printButton().disabled).toBeTrue();
    component.print();
    expect(markCardsPrinted).toHaveBeenCalledTimes(1);

    pending.next({
      success: true,
      message: '',
      data: { cardPrintedAt: PRINTED_AT, registrationNumbers: [4] },
    } as HttpResult<CardPrintResult>);
    pending.complete();
    fixture.detectChanges();
    expect(printButton().disabled).toBeFalse();
    expect(print).toHaveBeenCalledTimes(1);
  });
});
