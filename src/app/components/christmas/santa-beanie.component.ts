import { Component } from '@angular/core';

/**
 * A Santa beanie worn by the minutes circle of the leaving time, tilted to the right, with a
 * pompom that sways slowly.
 */
@Component({
  selector: 'app-santa-beanie',
  standalone: true,
  template: `
    <svg viewBox="0 0 130 104">
      <path
        d="M16 74 C13 42 33 16 62 13 C86 11 104 25 112 48 C116 61 116 74 113 86 L103 86 C103 71 98 58 89 53 C93 61 95 68 96 74 Z"
        fill="#c62f26"
      />
      <path
        d="M62 13 C86 11 104 25 112 48 C116 61 116 74 113 86 L103 86 C103 71 98 58 89 53 C86 36 76 22 62 13 Z"
        fill="#9f231d"
      />
      <path
        d="M28 40 C36 27 47 20 60 18"
        fill="none"
        stroke="#e45a4e"
        stroke-width="3.5"
        stroke-linecap="round"
        opacity="0.75"
      />
      <rect x="7" y="66" width="98" height="21" rx="10.5" fill="#fbf8f2" />
      <path
        d="M17 69 V84 M27 68 V85 M37 68 V85 M47 68 V85 M57 68 V85 M67 68 V85 M77 68 V85 M87 68 V85 M96 69 V84"
        stroke="#e6ded0"
        stroke-width="2"
        stroke-linecap="round"
      />
      <g class="pompom">
        <circle cx="109" cy="92" r="11" fill="#fbf8f2" />
        <circle
          cx="109"
          cy="92"
          r="11"
          fill="none"
          stroke="#e6ded0"
          stroke-width="1.6"
          stroke-dasharray="3 2.4"
        />
        <circle cx="105.5" cy="88.5" r="3.2" fill="#fff" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      position: absolute;
      width: 112%;
      left: -2%;
      top: -58%;
      transform: rotate(12deg);
      transform-origin: 45% 75%;
      pointer-events: none;
      line-height: 0;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
    }
    .pompom {
      transform-box: fill-box;
      transform-origin: 30% 0;
      animation: beanie-pompom 4s ease-in-out infinite;
    }
    @keyframes beanie-pompom {
      0%,
      100% {
        transform: rotate(-8deg);
      }
      50% {
        transform: rotate(8deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .pompom {
        animation: none;
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class SantaBeanieComponent {}
