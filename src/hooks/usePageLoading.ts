import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const usePageLoading = (delay: number = 300) => {
  const location = useLocation();
  const [settledPath, setSettledPath] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettledPath(location.pathname);
    }, delay);

    return () => clearTimeout(timer);
  }, [location.pathname, delay]);

  return settledPath !== location.pathname;
};
