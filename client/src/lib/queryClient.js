// TanStack Query settings for the whole app.
// It fetches data, caches it, retries failed requests and tracks loading states for us.
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

// When the login cookie expires in the middle of using the dashboard, any admin
// request answers 401. We then forget the logged-in admin, and the dashboard
// layout sends you back to the login page.
function handleSessionExpired(error) {
  const isAdminRequest = error?.config?.url?.startsWith('/admin');
  if (error?.response?.status === 401 && isAdminRequest) {
    queryClient.setQueryData(['me'], null);
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleSessionExpired }),
  mutationCache: new MutationCache({ onError: handleSessionExpired }),
  defaultOptions: {
    queries: {
      staleTime: 60_000, // data counts as fresh for a minute
      refetchOnWindowFocus: false,
      // Retry network problems and server errors, because a sleeping Render server
      // can fail the first request. 4xx errors and our own 503 won't fix themselves.
      retry: (failureCount, error) => {
        const status = error?.response?.status;
        if (status && status < 500) return false;
        if (status === 503) return false;
        return failureCount < 4;
      },
      retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 15_000),
    },
    mutations: { retry: false },
  },
});
