// A <Link> whose page change is animated with a view transition (Part 24).
// Ctrl-click, ⌘-click, Shift-click and middle-click still open new tabs as usual.
import { Link, useNavigate } from 'react-router';
import { navigateWithTransition } from '../lib/pageTransition.js';

export default function TransitionLink({ to, onClick, target, ...props }) {
  const navigate = useNavigate();

  const handleClick = (event) => {
    onClick?.(event);
    const newTab = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || target;
    if (event.defaultPrevented || newTab) return;
    event.preventDefault();
    navigateWithTransition(navigate, to);
  };

  return <Link to={to} target={target} onClick={handleClick} {...props} />;
}
