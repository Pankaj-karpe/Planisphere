import { queryClient } from '@/services/queryClient';
import { useAuthStore } from '@/state/authStore';
import { useChatStore } from '@/state/chatStore';

export function signOut(): void {
  useChatStore.getState().reset();
  useAuthStore.getState().logout();
  queryClient.removeQueries({ queryKey: ['agent'] });
}