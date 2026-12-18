import { useQuery } from '@tanstack/react-query';
import { fetchPortfolio } from '../api/public.js';

// Every public component calls this. TanStack Query makes only one request
// and shares the cached result with all of them.
export function usePortfolio() {
  return useQuery({
    queryKey: ['portfolio'],
    queryFn: fetchPortfolio,
    staleTime: 5 * 60_000,
  });
}
