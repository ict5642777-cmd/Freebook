import React, { useEffect, useState } from 'react';
import { LifeBuoy, Send, MessageSquare, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatRelativeTime } from './FbShared';

export function SupportView({ currentUser }: { currentUser: any }) {
  const isStaff = ['super_admin', 'admin', 'finance_admin', 'content_moderator', 'support_agent'].includes(currentUser.role);
  const [tickets, setTickets] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [category, setCategory] = useState('payment');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('normal');
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadTickets() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/support/tickets');
      setTickets(res.tickets || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, []);

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ category, subject, message, priority }),
      });
      setSubject('');
      setMessage('');
      setNotice('Support ticket submitted. Our team will respond in your inbox below.');
      await loadTickets();
    } catch (err: any) {
      setNotice(err.message || 'Could not submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReply(ticketId: string) {
    const body = (replyTexts[ticketId] || '').trim();
    if (!body) return;
    await apiFetch(`/api/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    setReplyTexts((p) => ({ ...p, [ticketId]: '' }));
    await loadTickets();
  }

  async function handleUpdateStatus(ticketId: string, status: string) {
    await apiFetch(`/api/admin/support/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }).catch(async () => {
      await apiFetch(`/api/support/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    });
    setNotice(`Ticket status updated to ${status}.`);
    await loadTickets();
  }

  const filteredTickets = tickets.filter((tk) => {
    if (statusFilter === 'open') return tk.status === 'open' || tk.status === 'pending';
    if (statusFilter === 'resolved') return tk.status === 'resolved' || tk.status === 'closed';
    return true;
  });

  const openCount = tickets.filter((tk) => tk.status === 'open' || tk.status === 'pending').length;
  const resolvedCount = tickets.filter((tk) => tk.status === 'resolved' || tk.status === 'closed').length;

  return (
    <div className="space-y-4">
      {notice && (
        <div className="fb-card flex items-center justify-between border border-[#0866FF]/30 bg-[#E7F3FF] px-4 py-2.5 text-[13px] font-medium text-[#050505]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header & Summary */}
      <div className="fb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF]">
            <LifeBuoy className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-[22px] font-bold text-[#050505]">Help & Support Inbox</h2>
            <p className="text-[13px] text-[#65676B]">
              {isStaff
                ? 'Review creator appeals, payout questions, and account requests across Freebook.'
                : 'Get help with payouts, monetization reviews, appeals, or account verification.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[13px] text-[#65676B] tabular-nums">
          <span>
            Open <strong className="text-[#050505]">{openCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Resolved <strong className="text-[#050505]">{resolvedCount}</strong>
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* New Support Ticket Form */}
        <div className="lg:col-span-5">
          <form onSubmit={handleCreateTicket} className="fb-card p-5 space-y-3.5">
            <div>
              <h3 className="text-[17px] font-bold text-[#050505]">Submit a support ticket</h3>
              <p className="text-[13px] text-[#65676B]">
                Share details below and track replies directly in your inbox.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-[14px]"
                >
                  <option value="payment">Payment / Payout Issue</option>
                  <option value="monetization">Monetization Review</option>
                  <option value="moderation_appeal">Moderation Appeal</option>
                  <option value="account">Account & Verification</option>
                  <option value="general">General Inquiry</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-[14px]"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Subject</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                className="fb-input w-full px-3 py-2 text-[14px]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Details</label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Include transaction IDs, campaign names, or post references..."
                className="fb-input w-full px-3 py-2 text-[14px]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !subject.trim() || !message.trim()}
              className="fb-btn-primary w-full py-2.5 text-[14px] disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        </div>

        {/* Tickets List */}
        <div className="space-y-4 lg:col-span-7">
          <div className="fb-card p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#F0F2F5] p-1">
              {([
                { id: 'all', label: `All (${tickets.length})` },
                { id: 'open', label: `Open (${openCount})` },
                { id: 'resolved', label: `Resolved (${resolvedCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    statusFilter === tab.id ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="fb-card p-8 text-center text-[14px] text-[#65676B]">
              Loading support inbox...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="fb-card p-10 text-center">
              <MessageSquare className="mx-auto h-10 w-10 text-[#BCC0C4]" />
              <div className="mt-3 text-[16px] font-bold text-[#050505]">No support tickets</div>
              <p className="mt-1 text-[13px] text-[#65676B]">
                Submit a new request on the left if you need assistance.
              </p>
            </div>
          ) : (
            filteredTickets.map((tk) => {
              const isResolved = tk.status === 'resolved' || tk.status === 'closed';
              return (
                <div key={tk.id} className="fb-card p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[16px] font-bold text-[#050505]">{tk.subject}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#65676B] tabular-nums">
                        <span className="font-mono-num">{tk.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{String(tk.category || '').replace('_', ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">Priority: {tk.priority}</span>
                        {tk.user_name && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{tk.user_name}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[13px] font-semibold capitalize ${
                          isResolved ? 'text-[#31A24C]' : 'text-[#0866FF]'
                        }`}
                      >
                        {isResolved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                        <span>{tk.status}</span>
                      </span>
                      {isStaff && (
                        <select
                          value={tk.status}
                          onChange={(e) => handleUpdateStatus(tk.id, e.target.value)}
                          className="fb-input px-2.5 py-1 text-[13px] font-semibold"
                        >
                          <option value="open">Open</option>
                          <option value="pending">Pending</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-[#E4E6EB] pt-3">
                    {(tk.messages || []).map((m: any) => (
                      <div
                        key={m.id}
                        className={`rounded-lg px-3.5 py-2.5 text-[13px] ${
                          m.is_staff_reply
                            ? 'bg-[#E7F3FF] text-[#050505]'
                            : 'bg-[#F0F2F5] text-[#050505]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-semibold">
                            {m.sender_name}
                            {m.is_staff_reply ? ' · Freebook Support' : ''}
                          </span>
                          {m.created_at && (
                            <span className="text-[#65676B]">{formatRelativeTime(m.created_at)}</span>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleReply(tk.id);
                      }}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        value={replyTexts[tk.id] || ''}
                        onChange={(e) => setReplyTexts((p) => ({ ...p, [tk.id]: e.target.value }))}
                        placeholder="Write a reply..."
                        className="flex-1 rounded-full bg-[#F0F2F5] px-4 py-2 text-[14px] text-[#050505] placeholder-[#65676B] outline-none focus:ring-1 focus:ring-[#0866FF]"
                      />
                      <button
                        type="submit"
                        disabled={!(replyTexts[tk.id] || '').trim()}
                        className="fb-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[13px] disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Reply</span>
                      </button>
                    </form>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
