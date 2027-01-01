import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, MessageSquare, Send } from 'lucide-react';
import type { MarketplaceNotification, MessageThread } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime } from '../lib/format.ts';

export function MessagesPage() {
  const { user, navigate, showToast } = useApp();
  const [tab, setTab] = useState<'messages' | 'notifications'>('messages');
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [notifications, setNotifications] = useState<MarketplaceNotification[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [msgRes, notifRes] = await Promise.all([
        apiRequest<{ threads: MessageThread[] }>('/api/messages'),
        apiRequest<{ notifications: MarketplaceNotification[] }>('/api/notifications'),
      ]);
      setThreads(msgRes.threads);
      setNotifications(notifRes.notifications);
      if (msgRes.threads.length > 0 && !selectedId) {
        setSelectedId(msgRes.threads[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load inbox.', 'error');
    }
  }, [selectedId, showToast, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeThread = threads.find((t) => t.id === selectedId) || null;

  const handleSelectThread = async (thread: MessageThread) => {
    setSelectedId(thread.id);
    if (user && thread.unreadBy.includes(user.id)) {
      try {
        await apiRequest(`/api/messages/${encodeURIComponent(thread.id)}/read`, { method: 'POST' });
        setThreads((prev) =>
          prev.map((t) =>
            t.id === thread.id ? { ...t, unreadBy: t.unreadBy.filter((id) => id !== user.id) } : t,
          ),
        );
      } catch {
        // Ignore read error
      }
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !reply.trim()) return;
    setSending(true);
    try {
      const res = await apiRequest<{ thread: MessageThread }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ threadId: activeThread.id, text: reply.trim() }),
      });
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setReply('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleReadAllNotifs = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update notifications.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <MessageSquare className="mx-auto h-12 w-12 text-orange-600" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">Messages & Notifications</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in to chat directly with suppliers and buyers, negotiate bulk orders, and track account alerts.
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-6 h-11 rounded-lg bg-orange-600 px-6 text-sm font-bold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  const unreadMsgCount = threads.filter((t) => t.unreadBy.includes(user.id)).length;
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-neutral-900">Inbox & Alerts</h1>
            <p className="text-sm text-slate-500">Direct buyer-seller negotiation threads and system updates.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('messages')}
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-bold ${
                tab === 'messages'
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              Messages ({unreadMsgCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('notifications')}
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-bold ${
                tab === 'notifications'
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Bell className="h-4 w-4" />
              Notifications ({unreadNotifCount})
            </button>
          </div>
        </div>

        {tab === 'messages' ? (
          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white lg:col-span-4">
              <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold text-slate-700">
                Conversations ({threads.length})
              </div>
              {threads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No conversations yet. Visit any product or supplier shop to send a message.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {threads.map((thr) => {
                    const isUnread = thr.unreadBy.includes(user.id);
                    const other = thr.participants.find((p) => p.userId !== user.id);
                    const last = thr.messages[thr.messages.length - 1];
                    return (
                      <button
                        key={thr.id}
                        type="button"
                        onClick={() => handleSelectThread(thr)}
                        className={`w-full px-4 py-3.5 text-left transition-colors ${
                          selectedId === thr.id ? 'bg-orange-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold text-neutral-900">
                            {other?.name || thr.subject}
                          </p>
                          {isUnread ? (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-green-600" />
                          ) : null}
                        </div>
                        <p className="truncate text-[11px] font-medium text-orange-600">{thr.subject}</p>
                        {last ? (
                          <p className="mt-1 truncate text-[11px] text-slate-500">{last.text}</p>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex min-h-[420px] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
              {activeThread ? (
                <>
                  <div className="border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-bold text-neutral-900">{activeThread.subject}</h2>
                    {activeThread.productName ? (
                      <p className="text-xs text-orange-600">About: {activeThread.productName}</p>
                    ) : null}
                  </div>
                  <div className="flex-1 space-y-3 overflow-y-auto p-5">
                    {activeThread.messages.map((msg) => {
                      const mine = msg.senderId === user.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                              mine
                                ? 'bg-orange-600 text-white'
                                : 'border border-slate-200 bg-slate-50 text-neutral-900'
                            }`}
                          >
                            <p className={`text-[10px] font-semibold ${mine ? 'text-orange-200' : 'text-slate-500'}`}>
                              {msg.senderName}
                            </p>
                            <p className="mt-0.5 leading-relaxed">{msg.text}</p>
                            <p className={`mt-1 text-[10px] ${mine ? 'text-orange-200' : 'text-slate-400'}`}>
                              {formatDateTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={handleSendReply}
                    className="flex gap-2 border-t border-slate-100 p-4"
                  >
                    <input
                      type="text"
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Write your reply..."
                      className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-orange-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-orange-600 px-4 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-10 text-sm text-slate-400">
                  Select a conversation to view messages.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <p className="text-sm font-bold text-neutral-900">Your Notifications</p>
              {unreadNotifCount > 0 ? (
                <button
                  type="button"
                  onClick={handleReadAllNotifs}
                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:underline"
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark all read
                </button>
              ) : null}
            </div>
            {notifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No notifications yet. Order updates, RFQs, and security alerts will appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => n.linkPath && navigate(n.linkPath)}
                    className={`flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 ${
                      !n.read ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-neutral-900">{n.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                    </div>
                    {!n.read ? (
                      <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-green-600" />
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
