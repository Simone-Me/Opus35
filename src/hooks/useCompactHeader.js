import { useEffect, useLayoutEffect, useRef, useState } from "react";

const MOBILE_QUERY = "(max-width: 720px)";
const COMPACT_HEIGHT = 60;
const FOLD_AFTER_SCROLL = 40;

// On phones the full header scrolls away with the page and is replaced by a
// one-line sticky bar. The bottom margin makes up for the lost height, so the
// content does not jump when the two are swapped. The menu button unfolds the
// bar into the full header, over the page, until the page is scrolled again.
export function useCompactHeader(isMenuOpen, closeMenu) {
  const headerRef = useRef(null);
  const fullHeightRef = useRef(0);
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);

    function update() {
      setIsCompact((previous) => {
        if (!previous && headerRef.current) {
          fullHeightRef.current = headerRef.current.offsetHeight;
        }

        return (
          media.matches &&
          window.scrollY > Math.max(fullHeightRef.current - COMPACT_HEIGHT, 8)
        );
      });
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const isUnfolded = isCompact && isMenuOpen;

  useEffect(() => {
    if (!isUnfolded) {
      return undefined;
    }

    const start = window.scrollY;

    function foldOnScroll() {
      if (Math.abs(window.scrollY - start) > FOLD_AFTER_SCROLL) {
        closeMenu();
      }
    }

    window.addEventListener("scroll", foldOnScroll, { passive: true });
    return () => window.removeEventListener("scroll", foldOnScroll);
  }, [isUnfolded, closeMenu]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const lostHeight = fullHeightRef.current - header.offsetHeight;
    header.style.marginBottom =
      isCompact && lostHeight > 0 ? `${lostHeight}px` : "";
  }, [isCompact, isUnfolded]);

  return { headerRef, isCompact, isUnfolded };
}
