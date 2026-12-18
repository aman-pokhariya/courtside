import { FiMoon, FiSun } from 'react-icons/fi';
import { useTheme } from '../hooks/useTheme.js';
import { toggleTheme } from '../lib/theme.js';

// The sun and moon button. Both icons are drawn on top of each other and the
// hidden one is rotated away, so switching looks like the sky turning.
export default function ThemeToggle({ className = 'icon-btn' }) {
  const theme = useTheme();
  const isDay = theme === 'day';

  const handleClick = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    toggleTheme({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  };

  const iconClass = 'absolute size-[18px] transition duration-500';
  return (
    <button
      type="button"
      onClick={handleClick}
      className={`relative overflow-hidden ${className}`}
      aria-label={isDay ? 'Switch to the night theme' : 'Switch to the day theme'}
      title={isDay ? 'Night theme' : 'Day theme'}
    >
      <FiSun aria-hidden="true" className={`${iconClass} ${isDay ? 'rotate-0 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} />
      <FiMoon aria-hidden="true" className={`${iconClass} ${isDay ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 opacity-100'}`} />
    </button>
  );
}
