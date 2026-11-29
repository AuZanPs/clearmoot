import { useQuery } from '@tanstack/react-query';
import type { Me } from '@clearmoot/shared';
import { api, ApiRequestError } from './api';

/** The signed-in organizer and their community, or null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api.get<Me>('/me');
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 60_000,
  });
}
