import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { CardPrintedSignComponent } from './card-printed-sign.component';

describe('CardPrintedSignComponent', () => {
  let fixture: ComponentFixture<CardPrintedSignComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardPrintedSignComponent, TranslateModule.forRoot()],
    }).compileComponents();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { cards: { printedOn: 'Printed on {{date}}' } });
    translate.use('en');
    fixture = TestBed.createComponent(CardPrintedSignComponent);
  });

  it('shows nothing when the card is not printed', () => {
    fixture.componentRef.setInput('printedAt', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('shows the print date when the card is printed', () => {
    fixture.componentRef.setInput('printedAt', '2026-11-30T10:00:00.000Z');
    fixture.detectChanges();
    const sign = fixture.nativeElement.querySelector('[data-testid="card-printed-sign"]');
    expect(sign.textContent.trim()).toBe('Printed on 30 / 11 / 2026');
  });
});
