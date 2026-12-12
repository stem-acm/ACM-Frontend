import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * The icon of a visitor badge (#138): a badge with a person, drawn with a thin stroke in the
 * color of the text. It is decorative: the text beside it says "Visitor".
 */
@Component({
  selector: 'app-visitor-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 24 24"
    [style.width.px]="size"
    [style.height.px]="size"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M9 3v4M15 3v4" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M8 18c.6-2 2-3 4-3s3.4 1 4 3" />
  </svg>`,
  styles: [':host { display: inline-flex; flex: none; }'],
})
export class VisitorIconComponent {
  /** The width and the height, in pixels. */
  @Input() size = 20;
}
