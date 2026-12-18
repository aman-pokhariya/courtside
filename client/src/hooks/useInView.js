import { useEffect, useState } from 'react';

// Becomes true (and stays true) once the element is near the screen.
// margin starts loading a little before it scrolls into view.
export function useInView(ref, margin = '300px') {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return undefined;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      // Check every entry: one call can bring an old "hidden" and a new "visible" (see Reveal.jsx).
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin, inView]);
  return inView;
}
