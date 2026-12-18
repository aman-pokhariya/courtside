import { useEffect, useRef, useState } from 'react';

// Wrap anything in <Reveal> and it animates in the first time it scrolls into view.
// IntersectionObserver is a browser API that tells us when an element becomes visible.
//
// variant picks the style (Part 22). index.css has one rule for each:
//   up     slides up (the default)       fade   only fades in
//   blur   comes into focus              zoom   grows into place
//   left   slides in from the left       right  slides in from the right
//   flip   swings down like a page       wipe   is uncovered from top to bottom
export default function Reveal({ as: Tag = 'div', variant = 'up', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      // One call can bring several entries for the element: after a quick jump to
      // a #section, "hidden" (from before the jump) and then "visible". Check them all.
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect(); // animate only once
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`reveal reveal-${variant} ${visible ? 'is-visible' : ''} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
