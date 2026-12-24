// A player's number on their team colours.
export default function Badge({ character, className = 'size-8 rounded-lg text-base' }) {
  const { number, kit } = character;
  return (
    <span className={`grid shrink-0 place-items-center font-display text-white ${className}`} style={{ background: `linear-gradient(135deg, ${kit.jersey}, ${kit.trim})`, textShadow: '0 1px 3px rgb(0 0 0 / .8)' }}>{number}</span>
  );
}
