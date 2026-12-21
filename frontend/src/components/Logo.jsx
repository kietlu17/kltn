// Shopping-bag mark drawn in currentColor; the S is cut out so the background shows through.
// public/logo.svg is the same drawing in the brand color, used as the favicon.
export default function Logo() {
  return (
    <svg className="logo-mark" viewBox="0 0 450 450" fill="none" aria-hidden="true">
      <mask id="logo-s" maskUnits="userSpaceOnUse" x="0" y="0" width="450" height="450">
        <rect width="450" height="450" fill="#fff" />
        <path d="M283 188C266 177 246 171 225 171C190 171 167 190 167 217C167 248 195 257 228 268C262 280 288 293 288 327C288 358 262 377 227 377C200 377 176 368 157 352" stroke="#000" strokeWidth="19" />
      </mask>
      <path d="M146 112C146 55 180 17 225 17S304 55 304 112" stroke="currentColor" strokeWidth="18" />
      <path d="M46 108H404Q423 108 422 127L407 397Q404 440 361 440H89Q46 440 43 397L28 127Q27 108 46 108Z" fill="currentColor" mask="url(#logo-s)" />
    </svg>
  );
}
