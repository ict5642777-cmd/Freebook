import React, { useState } from 'react';
import {
  Settings,
  User,
  Globe,
  Sparkles,
  ShieldCheck,
  LifeBuoy,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang } from '../lib/i18n';
import { Avatar } from './FbShared';

export function SettingsView({
  currentUser,
  professionalProfile,
  lang,
  onSwitchLang,
  onTogglePro,
  onRefreshUser,
  onNavigate,
  onOpenProfile,
}: {
  currentUser: any;
  professionalProfile: any;
  lang: Lang;
  onSwitchLang: (lang: Lang) => Promise<void>;
  onTogglePro: () => Promise<void>;
  onRefreshUser: () => Promise<void>;
  onNavigate: (tab: string) => void;
  onOpenProfile: (idOrUsername: string) => void;
}) {
  const [fullName, setFullName] = useState(currentUser.full_name || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [work, setWork] = useState(currentUser.work || '');
  const [city, setCity] = useState(currentUser.city || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          bio: bio.trim(),
          work: work.trim(),
          city: city.trim(),
        }),
      });
      await onRefreshUser();
      setNotice('Your account settings have been saved.');
    } catch (err: any) {
      setNotice(err.message || 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[820px] px-3 sm:px-6 py-5 pb-20 space-y-4">
      {notice && (
        <div className="fb-card flex items-center justify-between border border-[#0866FF]/30 bg-[#E7F3FF] px-4 py-2.5 text-[13px] font-medium text-[#050505]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#0866FF]" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="font-semibold text-[#0866FF] hover:underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="fb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E7F3FF] text-[#0866FF]">
            <Settings className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-[22px] font-bold text-[#050505]">Settings & Preferences</h1>
            <p className="text-[13px] text-[#65676B]">
              Manage your public Freebook profile, language, and creator mode preferences.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenProfile(currentUser.username || currentUser.id)}
          className="fb-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] whitespace-nowrap shrink-0"
        >
          <span>View Public Profile</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* General Profile Info */}
      <form onSubmit={handleSaveAccount} className="fb-card p-5 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#E4E6EB] pb-3">
          <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size={48} />
          <div>
            <div className="flex items-center gap-2 text-[16px] font-bold text-[#050505]">
              <User className="h-4 w-4 text-[#0866FF]" />
              <span>Account Information</span>
            </div>
            <div className="text-[13px] text-[#65676B]">
              @{currentUser.username} · {currentUser.email}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Full name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="fb-input w-full px-3 py-2 text-[14px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Current city</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Dhaka, New York"
              className="fb-input w-full px-3 py-2 text-[14px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Work / Role</label>
            <input
              value={work}
              onChange={(e) => setWork(e.target.value)}
              placeholder="e.g. Digital Creator at Freebook"
              className="fb-input w-full px-3 py-2 text-[14px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[13px] font-semibold text-[#050505]">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell friends a little about yourself..."
              className="fb-input w-full px-3 py-2 text-[14px]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="fb-btn-primary px-5 py-2 text-[14px] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Preferences & Security Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="fb-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-[16px] font-bold text-[#050505]">
            <Globe className="h-5 w-5 text-[#0866FF]" />
            <span>Language & Region</span>
          </div>
          <p className="text-[13px] text-[#65676B]">
            Choose your preferred interface language across Freebook.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onSwitchLang('en')}
              className={`flex-1 rounded-md py-2 text-[14px] font-semibold transition-colors ${
                lang === 'en' ? 'bg-[#0866FF] text-white' : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
              }`}
            >
              English (US)
            </button>
            <button
              type="button"
              onClick={() => onSwitchLang('bn')}
              className={`flex-1 rounded-md py-2 text-[14px] font-semibold transition-colors ${
                lang === 'bn' ? 'bg-[#0866FF] text-white' : 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
              }`}
            >
              বাংলা
            </button>
          </div>
        </div>

        <div className="fb-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-[16px] font-bold text-[#050505]">
            <Sparkles className="h-5 w-5 text-[#0866FF]" />
            <span>Professional Mode</span>
          </div>
          <p className="text-[13px] text-[#65676B]">
            Unlock creator analytics, audience insights, and monetization eligibility tools.
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className={`text-[13px] font-semibold ${professionalProfile?.is_active ? 'text-[#31A24C]' : 'text-[#65676B]'}`}>
              {professionalProfile?.is_active ? 'Active' : 'Off'}
            </span>
            <button
              type="button"
              onClick={onTogglePro}
              className={professionalProfile?.is_active ? 'fb-btn-secondary px-4 py-2 text-[13px]' : 'fb-btn-primary px-4 py-2 text-[13px]'}
            >
              {professionalProfile?.is_active ? 'Turn Off' : 'Turn On'}
            </button>
          </div>
        </div>
      </div>

      {/* Account Status & Support */}
      <div className="fb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-[#31A24C] shrink-0" />
          <div>
            <div className="text-[15px] font-bold text-[#050505]">
              Account Status: <span className="capitalize text-[#31A24C]">{currentUser.account_status || 'active'}</span>
            </div>
            <div className="text-[13px] text-[#65676B]">
              Country: {currentUser.country} · Verified: {currentUser.is_verified ? 'Yes' : 'No'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('support')}
          className="fb-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap"
        >
          <LifeBuoy className="h-4 w-4" />
          <span>Help & Support</span>
        </button>
      </div>
    </div>
  );
}
