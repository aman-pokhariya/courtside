// Everything that floats above the public pages: the command palette, the
// terminal, the AI chat and the flying moon (Part 14), and the effects from
// Parts 21 to 25: smooth scrolling, the custom cursor, pointer effects, click
// sparks, the scroll progress bar, the intro, the Matrix rain and the ambience.
import { useEffect } from 'react';
import ChatWidget from '../features/chat/ChatWidget.jsx';
import FlyingMoon from '../features/easter-egg/FlyingMoon.jsx';
import AmbientSound from '../features/fx/AmbientSound.jsx';
import ClickSparks from '../features/fx/ClickSparks.jsx';
import CustomCursor from '../features/fx/CustomCursor.jsx';
import MatrixRain from '../features/fx/MatrixRain.jsx';
import PointerEffects from '../features/fx/PointerEffects.jsx';
import Preloader from '../features/fx/Preloader.jsx';
import ScrollProgress from '../features/fx/ScrollProgress.jsx';
import SmoothScroll from '../features/fx/SmoothScroll.jsx';
import CommandPalette from '../features/palette/CommandPalette.jsx';
import TerminalOverlay from '../features/terminal/TerminalOverlay.jsx';
import { useCountVisit } from '../hooks/useCountOnce.js';
import { usePortfolio } from '../hooks/usePortfolio.js';
import { useComeBackTitle } from '../hooks/useTabTitle.js';
import { ui } from '../lib/uiStore.js';

// True when the visitor is typing in a box, so single-key shortcuts must stay quiet.
function isTyping(target) {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

// website: the full set. AmanOS turns off the parts that suit a scrolling page only.
export default function SiteOverlays({ showChatWidget = true, showTerminalOverlay = true, website = true }) {
  const { data } = usePortfolio();
  useCountVisit();
  useComeBackTitle();

  useEffect(() => {
    const onKey = (event) => {
      // Ctrl+K on Windows and Linux, ⌘K on a Mac.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        ui.openPalette();
      } else if (event.key === '`' && !isTyping(event.target)) {
        event.preventDefault();
        ui.openTerminal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const firstName = data?.profile?.name?.split(' ')[0] ?? 'me';

  return (
    <>
      <CommandPalette />
      {showTerminalOverlay && <TerminalOverlay />}
      {showChatWidget && data?.features?.chat && <ChatWidget firstName={firstName} />}
      <FlyingMoon />
      <MatrixRain />
      <AmbientSound />
      <PointerEffects />
      <ClickSparks />
      {website && (
        <>
          <SmoothScroll />
          <ScrollProgress />
          <CustomCursor />
          <Preloader />
        </>
      )}
    </>
  );
}
