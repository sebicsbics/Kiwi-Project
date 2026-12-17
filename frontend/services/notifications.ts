import { supabase } from '@/lib/supabase';

// Types written by notify_on_event (migrations 06 and 08).
export type NotificationType = 'joined' | 'left' | 'funded' | 'shipped' | 'received' | 'completed' | 'disputed' | 'refunded';

export interface Notification {
  id: number;
  contract_id: string | null;
  type: NotificationType | string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

const COLUMNS = 'id, contract_id, type, title, message, read_at, created_at';

function check(error: unknown, message: string) {
  if (error) throw new Error(message); // never surface raw database text
}

export const notificationsService = {
  async list(): Promise<Notification[]> {
    const { data, error } = await supabase
      .from('notifications')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .limit(50);
    check(error, 'No se pudieron cargar las notificaciones.');
    return data ?? [];
  },

  async unreadCount(): Promise<number> {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null);
    check(error, 'No se pudo cargar el contador.');
    return count ?? 0;
  },

  async markRead(id: number): Promise<void> {
    const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    check(error, 'No se pudo marcar como leída.');
  },

  async markAllRead(): Promise<void> {
    const { error } = await supabase.rpc('mark_all_notifications_read');
    check(error, 'No se pudieron marcar como leídas.');
  },

  /** Fires on new notifications and on read_at updates. Returns the unsubscribe function. */
  subscribe(uid: string, onChange: () => void): () => void {
    const channel = supabase
      .channel(`notifications-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, onChange)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },
};
