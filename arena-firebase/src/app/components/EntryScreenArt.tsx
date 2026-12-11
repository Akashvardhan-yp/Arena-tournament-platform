// Decorative character-art background layer shown behind early-entry screens
// (loading/splash and the mandatory update gate) before a player reaches the
// main app shell. Purely decorative: sits behind content with a brand-tinted
// scrim so text and controls stay fully legible, and never affects layout.
//
// Swap the two placeholder image paths below for the hosted character
// artwork URLs to have them appear here.
const LEFT_CHARACTER_URL = '/assets/images/default.svg';
const RIGHT_CHARACTER_URL = '/assets/images/default.svg';

export default function EntryScreenArt() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <img
        src={LEFT_CHARACTER_URL}
        alt=""
        className="absolute -left-10 bottom-0 h-[75%] max-h-[560px] w-auto select-none object-contain object-bottom opacity-25 sm:opacity-40"
      />
      <img
        src={RIGHT_CHARACTER_URL}
        alt=""
        className="absolute -right-10 bottom-0 h-[75%] max-h-[560px] w-auto select-none object-contain object-bottom opacity-25 sm:opacity-40 [transform:scaleX(-1)]"
      />
      <div className="absolute inset-0 bg-brand-gradient opacity-[0.06]" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/95" />
    </div>
  );
}
