import { useCallback, useState } from 'react';

export function useSidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const openMobileSidebar = useCallback(() => setMobileOpen(true), []);
  const closeMobileSidebar = useCallback(() => setMobileOpen(false), []);
  const toggleMobileSidebar = useCallback(
    () => setMobileOpen((prev) => !prev),
    [],
  );

  return {
    mobileOpen,
    openMobileSidebar,
    closeMobileSidebar,
    toggleMobileSidebar,
  };
}
