import { Component } from '@angular/core';
import { StarComponent } from './star.component';
import { FLAMBOYANT } from './star.util';

/**
 * The confirmation of a check-in: five small stars and three petals leave the check mark once,
 * and settle. Under a second, then nothing moves.
 */
@Component({
  selector: 'app-star-burst',
  standalone: true,
  imports: [StarComponent],
  template: `
    @for (piece of pieces; track $index) {
      <span
        class="piece"
        [style.--x.px]="piece.x"
        [style.--y.px]="piece.y"
        [style.--r.deg]="piece.turn"
        [style.animation-delay.ms]="piece.delay"
      >
        @if (piece.star) {
          <app-star [size]="piece.size" />
        } @else {
          <svg width="12" height="16" viewBox="-10 -13 20 26">
            <path
              d="M0 13 C-0.6 9 -1.2 6 -2.6 4.2 C-9 1.5 -10.5 -6 -7 -10.5 C-4.5 -13.2 -2 -11.5 0 -12.6 C2 -11.5 4.5 -13.2 7 -10.5 C10.5 -6 9 1.5 2.6 4.2 C1.2 6 0.6 9 0 13 Z"
              [attr.fill]="red"
            />
          </svg>
        }
      </span>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .piece {
      position: absolute;
      left: 50%;
      top: 50%;
      line-height: 0;
      opacity: 0;
      transform: translate(-50%, -50%);
      animation: burst 1.1s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
    }
    @keyframes burst {
      0% {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.2) rotate(0deg);
      }
      30% {
        opacity: 1;
      }
      70% {
        opacity: 1;
        transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) scale(1) rotate(var(--r));
      }
      100% {
        opacity: 0;
        transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y) + 14px)) scale(0.9)
          rotate(var(--r));
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host {
        display: none;
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class StarBurstComponent {
  red = FLAMBOYANT;
  /** Eight pieces on an upper fan, so they rise out of the badge rather than ring it. */
  pieces = Array.from({ length: 8 }, (_, index) => {
    const angle = (-200 + index * (220 / 7)) * (Math.PI / 180);
    const distance = index % 2 ? 92 : 112;
    return {
      x: Math.round(Math.cos(angle) * distance),
      y: Math.round(Math.sin(angle) * distance),
      turn: (index % 2 ? -1 : 1) * (20 + index * 9),
      star: index % 3 !== 1,
      size: index % 2 ? 16 : 22,
      delay: 350 + index * 35,
    };
  });
}
