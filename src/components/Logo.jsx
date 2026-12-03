// DelhiDrive wordmark, drawn as SVG so it stays crisp at any size and needs no
// image file. "DELHI" in the brand green, "DRIVE" in white, with the tagline
// rule underneath. The square logo itself is an image: public/logo-192.png.

import { cx } from '../lib/format';

const GREEN = '#128A4B';

/**
 * @param {object}  props
 * @param {boolean} props.tagline  show "Move To Your Destiny" underneath
 * @param {string}  props.driveColor  colour of the DRIVE half (dark surfaces want white)
 */
export function Logo({ className, tagline = true, driveColor = '#ffffff' }) {
  return (
    <svg
      viewBox={tagline ? '0 0 420 108' : '0 0 420 74'}
      className={cx('h-auto w-full', className)}
      role="img"
      aria-label="DelhiDrive — Move To Your Destiny"
    >
      <text
        x="0"
        y="56"
        fontFamily="Sora, Inter, Arial Black, sans-serif"
        fontSize="58"
        fontWeight="800"
        letterSpacing="-1"
      >
        <tspan fill={GREEN}>DELHI</tspan>
        <tspan fill={driveColor}>DRIVE</tspan>
      </text>

      {tagline && (
        <g>
          <line x1="2" y1="82" x2="52" y2="82" stroke={driveColor} strokeWidth="4" strokeLinecap="round" />
          <text
            x="210"
            y="90"
            textAnchor="middle"
            fontFamily="Inter, Segoe UI, sans-serif"
            fontSize="20"
            fontWeight="600"
            letterSpacing="3.4"
            fill={driveColor}
          >
            Move To Your Destiny
          </text>
          <line x1="368" y1="82" x2="418" y2="82" stroke={driveColor} strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

/** The square DelhiDrive logo, for the nav and tight spaces. */
export function LogoMark({ className }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}logo-192.png`}
      alt="DelhiDrive"
      width="192"
      height="192"
      className={cx('h-full w-full object-cover', className)}
    />
  );
}

export default Logo;
