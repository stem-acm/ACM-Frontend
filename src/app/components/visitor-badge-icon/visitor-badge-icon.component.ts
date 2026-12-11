import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The picture of a visitor badge (#138): a blue card on a red clip, with a green check mark and the word
 * "VISITOR". It marks the activities that accept visitors on the check-in page. It takes the
 * width of its host; the host carries the label for screen readers.
 */
@Component({
  selector: 'app-visitor-badge-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 96 88"
    stroke="#0f1424"
    stroke-width="3"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <!-- The card and the slot of the clip. -->
    <rect x="3" y="28" width="90" height="57" rx="8" fill="#5484c4" />
    <rect x="36" y="33" width="24" height="9" rx="4.5" fill="#fff" />
    <!-- The clip, with its hole. -->
    <rect x="40" y="2" width="16" height="35" rx="3" fill="#d64545" />
    <circle cx="48" cy="11" r="3.2" fill="#fff" stroke-width="2.5" />
    <path d="M12 48h72" fill="none" stroke-width="2.5" />
    <!-- The white square, with a green check mark: visitors are accepted. -->
    <rect x="11" y="54" width="25" height="25" rx="3" fill="#fff" stroke-width="2.5" />
    <path d="M16.5 67l5 5 9-11" fill="none" stroke="#1f9d55" stroke-width="4" />
    <!-- The word and two lines of text. -->
    <text
      x="42"
      y="66"
      textLength="43"
      lengthAdjust="spacingAndGlyphs"
      font-family="Arial, Helvetica, sans-serif"
      font-size="11.5"
      font-weight="700"
      fill="#0f1424"
      stroke="none"
    >
      VISITOR
    </text>
    <path d="M43 72h31M43 77.5h20" fill="none" stroke-width="2" />
  </svg>`,
  styles: [':host { display: block; } svg { display: block; width: 100%; height: auto; }'],
})
export class VisitorBadgeIconComponent {}
