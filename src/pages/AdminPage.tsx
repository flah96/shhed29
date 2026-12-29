import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LogOut, Mail, Plus, ShieldCheck, Smartphone, Trash2, Tv } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { defaultSettings, fetchPublicSettings } from '../lib/firestoreService';
import {
  loadIptvPlaylists,
  saveIptvPlaylists,
  type IptvPlaylist,
} from '../lib/iptvPlaylistsService';
import {
  fetchAllListingsAdmin,
  fetchFeedSourcesAdmin,
  fetchSections,
} from '../lib/listingsFirestoreService';
import type { CustomSection, FeedSource, Listing, SiteSettings } from '../types';
import { AdminFeedsTab } from './admin/AdminFeedsTab';
import { AdminListingsTab } from './admin/AdminListingsTab';
import { AdminSectionsTab } from './admin/AdminSectionsTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';

type AdminTab = 'sections' | 'listings' | 'feeds' | 'iptv' | 'settings';
type LoginMethod = 'google' | 'email' | 'phone';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'sections', label: 'الأقسام' },
  { id: 'listings', label: 'المحتوى والمنشورات' },
  { id: 'feeds', label: 'مصادر الروابط' },
  { id: 'iptv', label: 'قوائم IPTV' },
  { id: 'settings', label: 'الإعدادات' },
];

export function AdminPage() {
  const {
    authReady,
    isAdmin,
    needsEmailVerification,
    authError,
    authNotice,
    phoneCodeSent,
    clearMessages,
    signInAdmin,
    signInWithEmail,
    sendResetPassword,
    resendVerificationEmail,
    startPhoneSignIn,
    confirmPhoneCode,
    resetPhoneFlow,
    signOutAdmin,
  } = useAuth();
  const [tab, setTab] = useState<AdminTab>('sections');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('google');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('+249');
  const [otpInput, setOtpInput] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [settings, setSettings] = useState<SiteSettings>(defaultSettings());
  const [sections, setSections] = useState<CustomSection[]>([]);
  const [feeds, setFeeds] = useState<FeedSource[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [playlists, setPlaylists] = useState<IptvPlaylist[]>(() => loadIptvPlaylists());
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistUrl, setNewPlaylistUrl] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [notice, setNotice] = useState('');

  const notify = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? '' : curr)), 10000);
  };

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [s, sec, f, l] = await Promise.all([
        fetchPublicSettings(),
        fetchSections(),
        fetchFeedSourcesAdmin(),
        fetchAllListingsAdmin(),
      ]);
      setSettings(s);
      setSections(sec);
      setFeeds(f);
      setListings(l);
      setPlaylists(loadIptvPlaylists());
    } catch (error) {
      notify(error instanceof Error ? error.message : 'تعذر تحميل بيانات الإدارة.');
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, isAdmin, loadAdminData]);

  const handleAddPlaylist = (e: FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    const url = newPlaylistUrl.trim();
    if (!name || !/^https?:\/\//i.test(url)) {
      notify('يرجى إدخال اسم صحيح ورابط M3U/M3U8 يبدأ بـ http أو https.');
      return;
    }

    const created: IptvPlaylist = {
      id: `pl-${Date.now()}`,
      name,
      url,
    };
    const next = [...playlists, created];
    setPlaylists(next);
    saveIptvPlaylists(next);
    setNewPlaylistName('');
    setNewPlaylistUrl('');
    notify(`تمت إضافة القائمة «${name}».`);
  };

  const handleDeletePlaylist = (id: string) => {
    const target = playlists.find((p) => p.id === id);
    const filtered = playlists.filter((p) => p.id !== id);
    const next = filtered.length > 0 ? filtered : loadIptvPlaylists();
    setPlaylists(next);
    saveIptvPlaylists(next);
    if (target) {
      notify(`تم حذف القائمة «${target.name}».`);
    }
  };

  const handleMovePlaylistToTop = (id: string) => {
    const idx = playlists.findIndex((p) => p.id === id);
    if (idx <= 0) return;
    const next = [...playlists];
    const [picked] = next.splice(idx, 1);
    next.unshift(picked);
    setPlaylists(next);
    saveIptvPlaylists(next);
    notify(`تم جعل «${picked.name}» القائمة الافتراضية.`);
  };

  const handleSwitchLoginMethod = (next: LoginMethod) => {
    setLoginMethod(next);
    clearMessages();
    if (next !== 'phone') {
      resetPhoneFlow();
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingAuth(true);
    try {
      await signInWithEmail(emailInput, passwordInput);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handlePhoneSend = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingAuth(true);
    try {
      await startPhoneSignIn(phoneInput, 'admin-recaptcha-container');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handlePhoneConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingAuth(true);
    try {
      await confirmPhoneCode(otpInput);
    } finally {
      setSubmittingAuth(false);
    }
  };

  return (
    <>
      <SeoHead
        title="لوحة الإدارة — سدنويا"
        description="لوحة إدارة محتوى سدنويا."
        noIndex
      />

      <div className="sudnoya-container py-8 space-y-6">
        {!authReady ? (
          <div className="card-flat p-8 text-center text-[#5B6B7F]">
            جارٍ التحقق من الجلسة...
          </div>
        ) : !isAdmin ? (
          <div className="card-flat p-6 sm:p-8 max-w-lg mx-auto text-center space-y-5">
            <div className="w-14 h-14 rounded-md bg-[#E8F1F8] mx-auto flex items-center justify-center text-[#0B3B60]">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-[#1E293B]">إدارة سدنويا</h1>
              <p className="text-sm text-[#5B6B7F] leading-relaxed">
                الدخول متاح حصرياً عبر حساب المشرف المصرّح به والمحمي بقواعد أمان قاعدة البيانات.
              </p>
            </div>

            {authError ? (
              <p
                role="alert"
                className="bg-[#FEF3F2] border border-[#FECDCA] rounded px-4 py-2.5 text-sm text-[#B42318] font-medium"
              >
                {authError}
              </p>
            ) : null}

            {authNotice ? (
              <p
                role="status"
                className="bg-[#E8F1F8] border border-[#0B3B60]/20 rounded px-4 py-2.5 text-sm text-[#0B3B60] font-medium"
              >
                {authNotice}
              </p>
            ) : null}

            {needsEmailVerification ? (
              <div className="space-y-3 pt-1">
                <p className="text-sm text-[#8C5100] bg-[#FFF3DC] border border-[#F29C1F]/40 rounded px-4 py-3 leading-relaxed">
                  لم يتم تأكيد بريدك الإلكتروني بعد. افتح رسالة التأكيد في بريدك ثم أعد تسجيل الدخول.
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void resendVerificationEmail()}
                    className="btn-amber px-5 py-2.5 text-sm font-bold cursor-pointer"
                  >
                    إعادة إرسال رابط التأكيد
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutAdmin()}
                    className="btn-outline px-5 py-2.5 text-sm font-bold cursor-pointer"
                  >
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  role="tablist"
                  aria-label="طرق تسجيل الدخول"
                  className="grid grid-cols-3 gap-2 pt-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMethod === 'google'}
                    onClick={() => handleSwitchLoginMethod('google')}
                    className={`px-2 py-2 text-xs sm:text-sm font-bold cursor-pointer rounded border transition-colors ${
                      loginMethod === 'google'
                        ? 'bg-[#0B3B60] text-white border-[#0B3B60]'
                        : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:bg-[#F4F6F9]'
                    }`}
                  >
                    حساب Google
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMethod === 'email'}
                    onClick={() => handleSwitchLoginMethod('email')}
                    className={`px-2 py-2 text-xs sm:text-sm font-bold cursor-pointer rounded border transition-colors inline-flex items-center justify-center gap-1 ${
                      loginMethod === 'email'
                        ? 'bg-[#0B3B60] text-white border-[#0B3B60]'
                        : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:bg-[#F4F6F9]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    البريد
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMethod === 'phone'}
                    onClick={() => handleSwitchLoginMethod('phone')}
                    className={`px-2 py-2 text-xs sm:text-sm font-bold cursor-pointer rounded border transition-colors inline-flex items-center justify-center gap-1 ${
                      loginMethod === 'phone'
                        ? 'bg-[#0B3B60] text-white border-[#0B3B60]'
                        : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:bg-[#F4F6F9]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    الهاتف
                  </button>
                </div>

                {loginMethod === 'google' ? (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => void signInAdmin()}
                      className="btn-primary w-full px-7 py-3 text-sm font-bold cursor-pointer"
                    >
                      تسجيل الدخول بحساب Google
                    </button>
                  </div>
                ) : loginMethod === 'email' ? (
                  <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3 text-right pt-1">
                    <div>
                      <label htmlFor="admin-email" className="block text-xs font-bold text-[#1E293B] mb-1">
                        البريد الإلكتروني
                      </label>
                      <input
                        id="admin-email"
                        type="email"
                        dir="ltr"
                        required
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        className="w-full rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#1E293B] focus:outline-none focus:border-[#0B3B60]"
                        placeholder="example@gmail.com"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-password" className="block text-xs font-bold text-[#1E293B] mb-1">
                        كلمة المرور
                      </label>
                      <input
                        id="admin-password"
                        type="password"
                        dir="ltr"
                        required
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        className="w-full rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#1E293B] focus:outline-none focus:border-[#0B3B60]"
                        placeholder="••••••••"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingAuth}
                      className="btn-primary w-full px-6 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      {submittingAuth ? 'جارٍ التحقق...' : 'دخول بالبريد وكلمة المرور'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendResetPassword(emailInput)}
                      className="w-full text-center text-xs font-bold text-[#0B3B60] hover:underline cursor-pointer pt-1"
                    >
                      نسيت كلمة المرور؟ إرسال رابط إعادة التعيين
                    </button>
                  </form>
                ) : !phoneCodeSent ? (
                  <form onSubmit={(e) => void handlePhoneSend(e)} className="space-y-3 text-right pt-1">
                    <div>
                      <label htmlFor="admin-phone" className="block text-xs font-bold text-[#1E293B] mb-1">
                        رقم الهاتف مع مفتاح الدولة
                      </label>
                      <input
                        id="admin-phone"
                        type="tel"
                        dir="ltr"
                        required
                        autoComplete="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#1E293B] focus:outline-none focus:border-[#0B3B60]"
                        placeholder="+249912345678"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingAuth}
                      className="btn-primary w-full px-6 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      {submittingAuth ? 'جارٍ إرسال الرمز...' : 'إرسال رمز التحقق'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handlePhoneConfirm(e)} className="space-y-3 text-right pt-1">
                    <div>
                      <label htmlFor="admin-otp" className="block text-xs font-bold text-[#1E293B] mb-1">
                        رمز التحقق المرسل برسالة نصية
                      </label>
                      <input
                        id="admin-otp"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        required
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                        className="w-full rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-center tracking-widest font-bold text-[#1E293B] focus:outline-none focus:border-[#0B3B60]"
                        placeholder="000000"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingAuth}
                      className="btn-primary w-full px-6 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      {submittingAuth ? 'جارٍ التأكيد...' : 'تأكيد الدخول'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpInput('');
                        resetPhoneFlow();
                      }}
                      className="w-full text-center text-xs font-bold text-[#0B3B60] hover:underline cursor-pointer pt-1"
                    >
                      تغيير رقم الهاتف أو طلب رمز جديد
                    </button>
                  </form>
                )}

                <div id="admin-recaptcha-container" />
              </>
            )}
          </div>
        ) : (
          <>
            {/* Admin Header */}
            <header className="card-flat p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-[#1E293B]">
                  لوحة إدارة سدنويا
                </h1>
                <p className="text-xs sm:text-sm text-[#5B6B7F] mt-1">
                  حساب المشرف المصرّح به
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void signOutAdmin()}
                  className="btn-outline px-4 py-2 text-sm font-bold gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  خروج
                </button>
              </div>
            </header>

            {notice ? (
              <div
                role="status"
                aria-live="polite"
                className="bg-[#E8F1F8] border border-[#0B3B60]/20 rounded px-4 py-3 text-sm font-bold text-[#0B3B60]"
              >
                {notice}
              </div>
            ) : null}

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="surface-muted p-4">
                <p className="text-xs text-[#5B6B7F]">الأقسام</p>
                <p className="text-2xl font-bold text-[#0B3B60] tabular-nums mt-1">
                  {sections.length}
                </p>
              </div>
              <div className="surface-muted p-4">
                <p className="text-xs text-[#5B6B7F]">المحتوى المنشور</p>
                <p className="text-2xl font-bold text-[#0B3B60] tabular-nums mt-1">
                  {listings.filter((l) => l.status === 'published').length}
                </p>
              </div>
              <div className="surface-muted p-4">
                <p className="text-xs text-[#5B6B7F]">المسودات</p>
                <p className="text-2xl font-bold text-[#1E293B] tabular-nums mt-1">
                  {listings.filter((l) => l.status === 'draft').length}
                </p>
              </div>
              <div className="surface-muted p-4">
                <p className="text-xs text-[#5B6B7F]">المصادر النشطة</p>
                <p className="text-2xl font-bold text-[#1E293B] tabular-nums mt-1">
                  {feeds.filter((f) => f.active).length}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <nav aria-label="أقسام الإدارة" className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-pressed={tab === t.id}
                  className={`px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap ${
                    tab === t.id ? 'btn-primary' : 'btn-outline'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>

            {loadingData ? (
              <div className="card-flat p-8 text-center text-sm text-[#5B6B7F]">
                جارٍ تحميل بيانات لوحة الإدارة...
              </div>
            ) : tab === 'sections' ? (
              <AdminSectionsTab
                sections={sections}
                listings={listings}
                onChanged={loadAdminData}
                onNotify={notify}
              />
            ) : tab === 'feeds' ? (
              <AdminFeedsTab
                sections={sections}
                feeds={feeds}
                listings={listings}
                onChanged={loadAdminData}
                onNotify={notify}
              />
            ) : tab === 'listings' ? (
              <AdminListingsTab
                sections={sections}
                listings={listings}
                onChanged={loadAdminData}
                onNotify={notify}
              />
            ) : tab === 'iptv' ? (
              <section className="card-flat p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <Tv className="w-5 h-5 text-[#0B3B60]" />
                  <div>
                    <h2 className="text-lg font-bold text-[#1E293B]">إدارة قوائم IPTV</h2>
                    <p className="text-xs text-[#5B6B7F]">
                      إضافة وحذف قوائم M3U/M3U8 وتحديد القائمة الافتراضية في قسم القنوات الحية.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleAddPlaylist} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="اسم القائمة (مثال: قنوات رياضية)"
                    className="rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#1E293B]"
                    required
                  />
                  <input
                    type="url"
                    dir="ltr"
                    value={newPlaylistUrl}
                    onChange={(e) => setNewPlaylistUrl(e.target.value)}
                    placeholder="https://example.com/playlist.m3u"
                    className="rounded border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#1E293B]"
                    required
                  />
                  <button
                    type="submit"
                    className="btn-primary px-4 py-2.5 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة قائمة</span>
                  </button>
                </form>

                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {playlists.map((pl, index) => (
                    <div
                      key={pl.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-[#1E293B] truncate">{pl.name}</p>
                          {index === 0 ? (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-[#E8F1F8] text-[#0B3B60]">
                              افتراضية
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-[#5B6B7F] truncate" dir="ltr">
                          {pl.url}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {index > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleMovePlaylistToTop(pl.id)}
                            className="btn-outline px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            جعلها افتراضية
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDeletePlaylist(pl.id)}
                          aria-label={`حذف ${pl.name}`}
                          className="px-3 py-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <AdminSettingsTab settings={settings} onChanged={loadAdminData} onNotify={notify} />
            )}
          </>
        )}
      </div>
    </>
  );
}
