import { useEffect, useState } from 'react';

// Becomes true after `ms` milliseconds. Used to show "the server is waking up"
// only when loading is slow, so fast loads don't flash the message.
export function useDelayedFlag(ms) {
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOn(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return isOn;
}
