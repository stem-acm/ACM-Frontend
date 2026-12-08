import { Component, Input } from '@angular/core';
import { bethlehemStar, STAR_EDGE, STAR_GOLD } from './star.util';

/** A small gold Star of Bethlehem. With `glint`, it catches the light now and then. */
@Component({
  selector: 'app-star',
  standalone: true,
  template: `
    <svg [attr.width]="size" [attr.height]="size" viewBox="-50 -50 100 100">
      <polygon
        [attr.points]="points"
        [attr.fill]="gold"
        [attr.stroke]="edge"
        stroke-width="3"
        stroke-linejoin="round"
      />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    :host(.glint) svg {
      animation: star-glint 6s ease-in-out infinite;
    }
    @keyframes star-glint {
      0%,
      82%,
      100% {
        transform: scale(1) rotate(0deg);
        filter: none;
      }
      88% {
        transform: scale(1.18) rotate(8deg);
        filter: brightness(1.25);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host(.glint) svg {
        animation: none;
      }
    }
  `,
  host: { 'aria-hidden': 'true', '[class.glint]': 'glint' },
})
export class StarComponent {
  @Input() size = 24;
  @Input() glint = false;
  points = bethlehemStar(48);
  gold = STAR_GOLD;
  edge = STAR_EDGE;
}
