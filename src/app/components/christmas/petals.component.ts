import { Component } from '@angular/core';
import { FLAMBOYANT } from './star.util';

interface Petal {
  left: number;
  size: number;
  fall: number;
  delay: number;
  spin: number;
  /** The one petal in five of the flower that is white and streaked. */
  standard: boolean;
}

/**
 * Flamboyant petals drifting down behind the activities: the flame tree is in bloom in
 * Mahajanga at Christmas. Seven petals, slow, never in front of a tile.
 */
@Component({
  selector: 'app-petals',
  standalone: true,
  template: `
    @for (petal of petals; track $index) {
      <span
        class="petal"
        [style.left.%]="petal.left"
        [style.animation-duration.s]="petal.fall"
        [style.animation-delay.s]="petal.delay"
      >
        <svg
          [attr.width]="petal.size"
          [attr.height]="petal.size * 1.3"
          viewBox="-10 -13 20 26"
          [style.animation-duration.s]="petal.spin"
        >
          <path
            d="M0 13 C-0.6 9 -1.2 6 -2.6 4.2 C-9 1.5 -10.5 -6 -7 -10.5 C-4.5 -13.2 -2 -11.5 0 -12.6 C2 -11.5 4.5 -13.2 7 -10.5 C10.5 -6 9 1.5 2.6 4.2 C1.2 6 0.6 9 0 13 Z"
            [attr.fill]="petal.standard ? '#f6efe2' : red"
          />
          @if (petal.standard) {
            <path
              d="M0 8 L0 -7 M0 1 L-4.5 -6 M0 1 L4.5 -6 M0 -3 L-6 -3 M0 -3 L6 -3"
              stroke="#d1372b"
              stroke-width="1.1"
              stroke-linecap="round"
              fill="none"
            />
          } @else {
            <path
              d="M0 10 C-0.5 3 0 -2 0 -8 M0 -1 C-2 -4 -4 -6 -5 -9 M0 -1 C2 -4 4 -6 5 -9"
              stroke="#a82820"
              stroke-width="0.7"
              fill="none"
            />
          }
        </svg>
      </span>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 0;
    }
    .petal {
      position: absolute;
      top: -40px;
      opacity: 0.85;
      animation: petal-fall linear infinite;
    }
    .petal svg {
      display: block;
      animation: petal-spin ease-in-out infinite alternate;
    }
    /* The petals fall through the height of the step, not the window. */
    @keyframes petal-fall {
      0% {
        top: -40px;
        transform: translateX(0);
      }
      25% {
        transform: translateX(26px);
      }
      50% {
        transform: translateX(-8px);
      }
      75% {
        transform: translateX(30px);
      }
      100% {
        top: 100%;
        transform: translateX(4px);
      }
    }
    @keyframes petal-spin {
      from {
        transform: rotate(-35deg) rotateY(-35deg);
      }
      to {
        transform: rotate(45deg) rotateY(45deg);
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
export class PetalsComponent {
  red = FLAMBOYANT;
  petals: Petal[] = Array.from({ length: 7 }, (_, index) => ({
    // Spread over the width, not in clumps.
    left: 4 + index * 14 + Math.random() * 8,
    size: 22 + Math.random() * 8,
    fall: 11 + Math.random() * 7,
    delay: -Math.random() * 18,
    spin: 2.5 + Math.random() * 2,
    standard: index === 3,
  }));
}
