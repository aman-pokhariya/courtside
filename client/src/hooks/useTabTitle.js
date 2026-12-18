import { useEffect } from 'react';

// When the visitor switches to another tab, the title changes to a little
// message, and goes back when they return (Part 25).
export function useComeBackTitle(message = '🌅 Come back, the sun is still setting…') {
  useEffect(() => {
    let saved = document.title;
    const onVisibility = () => {
      if (document.hidden) {
        saved = document.title;
        document.title = message;
      } else if (document.title === message) {
        document.title = saved;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [message]);
}
