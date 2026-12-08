import { Component } from '@angular/core';
import { bethlehemStar, STAR_GOLD } from './star.util';

/** Small fixed stars of the sky, as x, y, radius; the `twinkle` ones breathe slowly. */
const SKY = [
  [38, 30, 1.2],
  [84, 62, 0.9],
  [120, 22, 1.4, 1],
  [168, 48, 0.8],
  [214, 18, 1],
  [252, 70, 1.1],
  [296, 34, 0.9, 1],
  [330, 88, 0.8],
  [470, 24, 1.2],
  [506, 76, 0.9, 1],
  [536, 40, 1.1],
  [446, 108, 0.8],
  [64, 104, 0.8],
  [190, 96, 0.9],
] as const;

/**
 * The closed screen at Christmas: Mahajanga at night, its baobabs on the horizon, and the
 * Star of Bethlehem over them, slowly brightening and fading.
 */
@Component({
  selector: 'app-night-sky',
  standalone: true,
  template: `
    <svg viewBox="0 0 560 200" role="presentation">
      <defs>
        <linearGradient id="night-sky-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0b2149" />
          <stop offset="1" stop-color="#1d4a96" />
        </linearGradient>
        <radialGradient id="night-sky-halo">
          <stop offset="0" [attr.stop-color]="gold" stop-opacity="0.55" />
          <stop offset="0.35" [attr.stop-color]="gold" stop-opacity="0.16" />
          <stop offset="1" [attr.stop-color]="gold" stop-opacity="0" />
        </radialGradient>
        <clipPath id="night-sky-frame"><rect width="560" height="200" rx="18" /></clipPath>
      </defs>
      <g clip-path="url(#night-sky-frame)">
        <rect width="560" height="200" fill="url(#night-sky-fill)" />

        @for (star of sky; track $index) {
          <circle
            [attr.cx]="star[0]"
            [attr.cy]="star[1]"
            [attr.r]="star[2]"
            fill="#dfe8f7"
            [class.twinkle]="star[3]"
            [style.animation-delay.s]="$index * 0.7"
          />
        }

        <g transform="translate(404 62)">
          <circle class="halo" r="78" fill="url(#night-sky-halo)" />
          <g class="rays" [attr.stroke]="gold" stroke-linecap="round">
            <line x1="0" y1="-62" x2="0" y2="96" stroke-width="1.2" opacity="0.45" />
            <line x1="-58" y1="0" x2="58" y2="0" stroke-width="1" opacity="0.35" />
          </g>
          <polygon [attr.points]="star" [attr.fill]="gold" />
          <circle r="3.4" fill="#fff8e6" />
        </g>

        <path
          d="M0 200 L0 170 C90 160 170 168 250 163 C340 157 430 170 560 158 L560 200 Z"
          fill="#081733"
        />

        <g transform="translate(150 170)" fill="#081733" stroke="#081733" stroke-linecap="round">
          <path stroke="none" d="M-24 0 C-31 -32 -27 -62 -14 -88 L14 -88 C27 -62 31 -32 24 0 Z" />
          <g fill="none" stroke-width="7">
            <path d="M-8 -86 C-20 -100 -34 -106 -46 -104" />
            <path d="M-4 -88 C-10 -106 -16 -118 -22 -124" />
            <path d="M2 -88 C4 -108 2 -120 6 -130" />
            <path d="M6 -88 C16 -104 28 -112 40 -114" />
            <path d="M10 -86 C24 -94 38 -94 50 -90" />
          </g>
          <g fill="none" stroke-width="3.5">
            <path d="M-36 -105 L-42 -115" />
            <path d="M-16 -118 L-9 -128" />
            <path d="M30 -111 L34 -122" />
            <path d="M42 -93 L52 -100" />
            <path d="M4 -122 L-3 -133" />
          </g>
        </g>

        <g
          transform="translate(470 166) scale(0.55)"
          fill="#081733"
          stroke="#081733"
          stroke-linecap="round"
        >
          <path stroke="none" d="M-24 0 C-31 -32 -27 -62 -14 -88 L14 -88 C27 -62 31 -32 24 0 Z" />
          <g fill="none" stroke-width="7">
            <path d="M-6 -86 C-18 -98 -30 -100 -40 -96" />
            <path d="M0 -88 C0 -104 -4 -114 -2 -124" />
            <path d="M8 -86 C20 -98 32 -102 42 -100" />
          </g>
        </g>
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: min(560px, 100%);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
    }
    .halo {
      transform-origin: 0 0;
      animation: night-sky-breathe 7s ease-in-out infinite;
    }
    .twinkle {
      animation: night-sky-twinkle 5s ease-in-out infinite;
    }
    @keyframes night-sky-breathe {
      0%,
      100% {
        opacity: 0.55;
        transform: scale(0.92);
      }
      50% {
        opacity: 1;
        transform: scale(1.06);
      }
    }
    @keyframes night-sky-twinkle {
      0%,
      100% {
        opacity: 0.9;
      }
      50% {
        opacity: 0.2;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .halo,
      .twinkle {
        animation: none;
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class NightSkyComponent {
  sky = SKY;
  gold = STAR_GOLD;
  star = bethlehemStar(32);
}
