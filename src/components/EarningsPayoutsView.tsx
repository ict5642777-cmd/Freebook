import React, { useEffect, useState } from 'react';
import { Download, Wallet, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiFetch, downloadCsv } from '../lib/api';
import { Lang, t } from '../lib/i18n';
import { BarComparisonChart } from './Charts';

export function EarningsPayoutsView({ lang }: { lang: Lang }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'video_ad_earning' | 'subscription_earning' | 'gift_earning' | 'payout'>('all');

  // Payout Account Form
  const [providerKey, setProviderKey] = useState('stripe');
  const [country, setCountry] = useState('US');
  const [holderName, setHolderName] = useState('');
  const [accountIdent, setAccountIdent] = useState('');
  const [routingCode, setRoutingCode] = useState('');

  // Withdrawal Form
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('50');

  async function loadEarnings() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/earnings');
      setData(res);
      setCountry(res.userCountry || 'US');
      if (res.payoutAccounts?.length && !selectedAccountId) {
        setSelectedAccountId(res.payoutAccounts[0].id);
      }
      const avail = res.providers?.find((p: any) => p.countries.includes(res.userCountry || 'US'));
      if (avail) setProviderKey(avail.key);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEarnings();
  }, []);

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    setNotice('');
    try {
      await apiFetch('/api/payout-accounts', {
        method: 'POST',
        body: JSON.stringify({
          providerKey,
          country,
          accountHolderName: holderName,
          accountIdentifier: accountIdent,
          routingCode,
        }),
      });
      setHolderName('');
      setAccountIdent('');
      setRoutingCode('');
      setNotice('Verified payout account added.');
      await loadEarnings();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function handleRequestPayout(e: React.FormEvent) {
    e.preventDefault();
    setNotice('');
    try {
      await apiFetch('/api/payout-requests', {
        method: 'POST',
        body: JSON.stringify({
          payoutAccountId: selectedAccountId,
          amount: Number(withdrawAmount),
        }),
      });
      setNotice('Withdrawal request submitted to Finance Admin review queue.');
      await loadEarnings();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="fb-card h-24 animate-pulse bg-white" />
        <div className="fb-card h-64 animate-pulse bg-white" />
      </div>
    );
  }

  const e = data?.earnings || {};
  const availableProviders = (data?.providers || []).filter((p: any) => p.countries.includes(country.toUpperCase()));
  const filteredLedger = (data?.ledger || []).filter((row: any) =>
    ledgerFilter === 'all' ? true : String(row.transaction_type || '').includes(ledgerFilter)
  );

  return (
    <div className="space-y-4">
      {notice && (
        <div className="fb-card flex items-center justify-between border border-[#0866FF]/30 bg-[#E7F3FF] px-4 py-2.5 text-[13px] font-medium text-[#050505]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="fb-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-[20px] font-bold text-[#050505]">Earnings Overview & Payouts</h2>
          <p className="mt-0.5 text-[13px] text-[#65676B]">
            Double-entry append-only creator ledger with country-verified payout settlement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv('freebook-financial-ledger.csv', data?.ledger || [])}
          className="fb-btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>{t(lang, 'exportCsv')}</span>
        </button>
      </div>

      {/* Balance KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: t(lang, 'estimatedEarnings'), val: e.lifetime_earnings || 0, sub: 'Cumulative net revenue' },
          { label: t(lang, 'availableBalance'), val: e.available_balance || 0, sub: 'Ready to withdraw', highlight: true },
          { label: t(lang, 'pendingBalance'), val: e.pending_balance || 0, sub: 'Clearing window' },
          { label: t(lang, 'approvedBalance'), val: e.approved_balance || 0, sub: 'Queued for payout' },
          { label: t(lang, 'paidBalance'), val: e.paid_balance || 0, sub: 'Settled payouts', positive: true },
        ].map((item) => (
          <div key={item.label} className="fb-card p-4">
            <div className="text-[13px] font-medium text-[#65676B]">{item.label}</div>
            <div
              className={`mt-1 text-[22px] font-bold tabular-nums ${
                item.highlight ? 'text-[#0866FF]' : item.positive ? 'text-[#31A24C]' : 'text-[#050505]'
              }`}
            >
              ${Number(item.val).toFixed(2)}
            </div>
            <div className="mt-1 text-[12px] text-[#65676B]">{item.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Revenue by Source */}
        <div className="lg:col-span-5">
          <BarComparisonChart
            title="Revenue by Monetization Source"
            subtitle="Lifetime earnings breakdown across active programs"
            items={[
              { label: 'Video Advertising', value: Number(e.video_ad_revenue || 0) },
              { label: 'Content Advertising', value: Number(e.content_ad_revenue || 0) },
              { label: 'Creator Subscriptions', value: Number(e.subscription_revenue || 0) },
              { label: 'Stars & Virtual Gifts', value: Number(e.gift_revenue || 0) },
            ]}
          />
        </div>

        {/* Withdrawal Request & Payout Account Form */}
        <div className="grid gap-4 md:grid-cols-2 lg:col-span-7">
          <form onSubmit={handleRequestPayout} className="fb-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#0866FF]" />
              <h3 className="text-[16px] font-bold text-[#050505]">{t(lang, 'requestWithdrawal')}</h3>
            </div>
            <div className="space-y-3 text-[13px]">
              <div className="rounded-lg bg-[#F0F2F5] p-2.5 text-[#65676B]">
                Minimum withdrawal: <span className="font-bold tabular-nums text-[#050505]">${Number(data?.minWithdrawalUsd || 25).toFixed(2)}</span>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#65676B]">Verified Payout Account</label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-[13px]"
                >
                  {(data?.payoutAccounts || []).map((pa: any) => (
                    <option key={pa.id} value={pa.id}>
                      {pa.provider_key.toUpperCase()} ({pa.country}) · {pa.account_identifier_masked}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#65676B]">Amount (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min={data?.minWithdrawalUsd || 25}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-[14px] tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={!data?.payoutAccounts?.length}
                className="fb-btn-primary w-full px-4 py-2 text-[14px] disabled:opacity-50"
              >
                Submit Withdrawal Request
              </button>
            </div>
          </form>

          <form onSubmit={handleAddAccount} className="fb-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0866FF]" />
              <h3 className="text-[16px] font-bold text-[#050505]">{t(lang, 'addPayoutAccount')}</h3>
            </div>
            <div className="space-y-2.5 text-[13px]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Country</label>
                  <select
                    value={country}
                    onChange={(e) => {
                      const nextC = e.target.value;
                      setCountry(nextC);
                      const firstMatch = (data?.providers || []).find((p: any) => p.countries.includes(nextC));
                      if (firstMatch) setProviderKey(firstMatch.key);
                    }}
                    className="fb-input w-full px-2.5 py-2 text-[13px]"
                  >
                    <option value="US">United States (US)</option>
                    <option value="BD">Bangladesh (BD)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="IN">India (IN)</option>
                    <option value="DE">Germany (DE)</option>
                    <option value="SG">Singapore (SG)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#65676B]">Provider</label>
                  <select
                    value={providerKey}
                    onChange={(e) => setProviderKey(e.target.value)}
                    className="fb-input w-full px-2.5 py-2 text-[13px]"
                  >
                    {availableProviders.map((p: any) => (
                      <option key={p.key} value={p.key}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <input
                type="text"
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Account Holder Full Name"
                className="fb-input w-full px-3 py-2"
              />
              <input
                type="text"
                required
                value={accountIdent}
                onChange={(e) => setAccountIdent(e.target.value)}
                placeholder={country === 'BD' ? 'bKash / Nagad Number or Bank Acct' : 'Account / IBAN / PayPal Email'}
                className="fb-input w-full px-3 py-2"
              />
              <input
                type="text"
                value={routingCode}
                onChange={(e) => setRoutingCode(e.target.value)}
                placeholder="Routing / SWIFT Code (optional)"
                className="fb-input w-full px-3 py-2"
              />
              <button type="submit" className="fb-btn-secondary w-full px-4 py-2 text-[14px]">
                Verify & Save Account
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Payout Requests History */}
      <div className="fb-card p-5">
        <h3 className="mb-3 text-[16px] font-bold text-[#050505]">Payout Requests & Settlement Status</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#CED0D4] text-[#65676B]">
                <th className="py-2 pr-3 font-semibold">Request ID</th>
                <th className="py-2 px-2 font-semibold">Provider</th>
                <th className="py-2 px-2 font-semibold">Destination</th>
                <th className="py-2 px-2 text-right font-semibold">Amount</th>
                <th className="py-2 px-2 font-semibold">Status</th>
                <th className="py-2 pl-2 font-semibold">Provider Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E6EB]">
              {(data?.payoutRequests || []).map((pr: any) => (
                <tr key={pr.id} className="hover:bg-[#F2F2F2]">
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-[#050505]">{pr.id}</td>
                  <td className="py-2.5 px-2 uppercase text-[#050505]">{pr.provider_key}</td>
                  <td className="py-2.5 px-2 tabular-nums text-[#65676B]">{pr.account_identifier_masked}</td>
                  <td className="py-2.5 px-2 text-right font-bold tabular-nums text-[#050505]">${Number(pr.amount).toFixed(2)}</td>
                  <td className="py-2.5 px-2">
                    <span
                      className={`font-semibold ${
                        pr.status === 'Paid'
                          ? 'text-[#31A24C]'
                          : pr.status === 'Rejected' || pr.status === 'Failed'
                          ? 'text-[#E41E3F]'
                          : 'text-[#D97706]'
                      }`}
                    >
                      {pr.status}
                    </span>
                  </td>
                  <td className="py-2.5 pl-2 font-mono text-[12px] text-[#65676B]">{pr.provider_reference || 'Awaiting settlement'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Ledger Table */}
      <div className="fb-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#050505]">Auditable Financial Ledger</h3>
            <p className="flex items-center gap-1.5 text-[12px] text-[#65676B]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" /> Append-only double-entry ledger · Test Mode entries marked
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F0F2F5] p-1">
            {[
              { id: 'all', label: 'All Entries' },
              { id: 'video_ad_earning', label: 'Video Ads' },
              { id: 'subscription_earning', label: 'Subscriptions' },
              { id: 'gift_earning', label: 'Gifts' },
              { id: 'payout', label: 'Payouts' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLedgerFilter(f.id as any)}
                className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  ledgerFilter === f.id ? 'bg-white text-[#0866FF] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#CED0D4] text-[#65676B]">
                <th className="py-2 pr-3 font-semibold">Transaction ID</th>
                <th className="py-2 px-2 font-semibold">Type</th>
                <th className="py-2 px-2 font-semibold">Bucket</th>
                <th className="py-2 px-2 text-right font-semibold">Gross</th>
                <th className="py-2 px-2 text-right font-semibold">Net Amount</th>
                <th className="py-2 px-2 font-semibold">Status</th>
                <th className="py-2 pl-2 text-right font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E6EB]">
              {filteredLedger.map((row: any) => (
                <tr key={row.id} className="hover:bg-[#F2F2F2]">
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-[#050505]">{row.transaction_id}</td>
                  <td className="py-2.5 px-2 text-[#050505]">{row.transaction_type}</td>
                  <td className="py-2.5 px-2 text-[#65676B]">{row.account_bucket} ({row.entry_direction})</td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-[#65676B]">${Number(row.gross_amount).toFixed(2)}</td>
                  <td className="py-2.5 px-2 text-right font-bold tabular-nums text-[#050505]">${Number(row.amount).toFixed(2)}</td>
                  <td className="py-2.5 px-2 font-semibold text-[#31A24C] capitalize">{row.status}{row.is_test_mode ? ' (Test)' : ''}</td>
                  <td className="py-2.5 pl-2 text-right tabular-nums text-[#65676B]">{String(row.created_at).slice(0, 19)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
