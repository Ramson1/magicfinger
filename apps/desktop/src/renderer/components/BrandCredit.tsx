import blackboxLogo from '../assets/blackbox-logo.png';

/** Developer credit link. Opens in the user's normal web browser. */
export const BLACKBOX_URL = 'https://blackboxtech.online';

/**
 * "Design & Developed by BLACK-BOX TECH" credit with the BLACK-BOX logo.
 * Click it to open https://blackboxtech.online in the web browser.
 */
export default function BrandCredit({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <a
      className={`brand-credit ${className}`}
      style={style}
      href={BLACKBOX_URL}
      target="_blank"
      rel="noreferrer noopener"
      title="Design & Developed by BLACK-BOX TECH. Open blackboxtech.online."
      aria-label="Design and developed by BLACK-BOX TECH. Open blackboxtech.online."
    >
      <span className="brand-credit-logo">
        <img src={blackboxLogo} alt="BLACK-BOX TECH logo" draggable={false} />
      </span>
      <span>Design &amp; Developed by <b>BLACK-BOX TECH</b></span>
    </a>
  );
}
