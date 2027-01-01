import { useState } from 'react';
import { KeyRound, Shield } from 'lucide-react';
import type { AccountType, UserRecord } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { UGANDA_CITIES } from '../lib/format.ts';

type AuthMode = 'login' | 'register' | 'claim_admin' | 'recover';

export function AuthPage() {
  const { setSession, navigate, showToast, needsAdminSetup, refreshCatalog } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Uganda');
  const [city, setCity] = useState('Kampala');
  const [accountType, setAccountType] = useState<AccountType>('individual');
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Recovery OTP state
  const [recoveryPurpose, setRecoveryPurpose] = useState<'password' | 'pin'>('password');
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'confirm'>('request');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewSecret, setRecoveryNewSecret] = useState('');
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserRecord }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSession(res.token, res.user);
        showToast(`Welcome back, ${res.user.name}.`, 'success');
        if (res.user.role === 'admin') navigate('/admin');
        else if (res.user.role === 'seller') navigate('/seller');
        else navigate('/account');
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserRecord }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            username: username.trim() || undefined,
            email,
            phone,
            country,
            city,
            accountType,
            pin: pin.trim() || undefined,
            password,
          }),
        });
        setSession(res.token, res.user);
        showToast('Account created successfully!', 'success');
        navigate('/account');
      } else if (mode === 'claim_admin') {
        const res = await apiRequest<{ token: string; user: UserRecord }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
        setSession(res.token, res.user);
        await refreshCatalog();
        showToast('Administrator account claimed.', 'success');
        navigate('/admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setRecoveryMsg(null);
    setPreviewCode(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        previewCode?: string;
      }>('/api/auth/recovery/request', {
        method: 'POST',
        body: JSON.stringify({ identifier: recoveryIdentifier, purpose: recoveryPurpose }),
      });
      setRecoveryMsg(res.message);
      if (res.previewCode) setPreviewCode(res.previewCode);
      setRecoveryStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate recovery code.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/recovery/confirm', {
        method: 'POST',
        body: JSON.stringify({
          identifier: recoveryIdentifier,
          purpose: recoveryPurpose,
          code: recoveryCode,
          newSecret: recoveryNewSecret,
        }),
      });
      showToast(res.message, 'success');
      setRecoveryCode('');
      setRecoveryNewSecret('');
      setPreviewCode(null);
      setRecoveryStep('request');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="kdm-fade-in mx-auto flex max-w-lg flex-col px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-9 shadow-sm">
        <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">
          {mode === 'login'
            ? 'Sign In to Kisakye'
            : mode === 'register'
              ? 'Create Marketplace Account'
              : mode === 'recover'
                ? 'Recover Password or PIN'
                : 'First-Run Admin Setup'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {mode === 'claim_admin'
            ? 'Claim the single administrator account for this marketplace instance. This option locks automatically once created.'
            : mode === 'recover'
              ? 'Reset your forgotten password or security PIN using a temporary 6-digit expiring OTP code.'
              : 'Shop retail & wholesale, manage orders, RFQs, and subscriptions securely.'}
        </p>

        {mode !== 'claim_admin' && mode !== 'recover' ? (
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              Register
            </button>
          </div>
        ) : null}

        {mode === 'recover' ? (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setRecoveryPurpose('password');
                  setRecoveryStep('request');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  recoveryPurpose === 'password' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                Forgot Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryPurpose('pin');
                  setRecoveryStep('request');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold ${
                  recoveryPurpose === 'pin' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                Forgot PIN
              </button>
            </div>

            {recoveryMsg ? (
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-3 text-xs text-neutral-900">
                <p>{recoveryMsg}</p>
                {previewCode ? (
                  <p className="mt-2 font-mono text-sm font-extrabold tracking-widest text-orange-700">
                    Preview OTP Code: {previewCode}
                  </p>
                ) : null}
              </div>
            ) : null}

            {recoveryStep === 'request' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Registered Email, Username, or Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryIdentifier}
                    onChange={(e) => setRecoveryIdentifier(e.target.value)}
                    placeholder="e.g. name@example.com or 0772..."
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                {error ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {error}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  {loading ? 'Generating Code...' : 'Send 6-Digit Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmOtp} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600">6-Digit OTP Code</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-base tracking-widest focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    {recoveryPurpose === 'pin' ? 'New 4–6 Digit Security PIN' : 'New Password (min 6 chars)'}
                  </label>
                  <input
                    type={recoveryPurpose === 'pin' ? 'text' : 'password'}
                    required
                    maxLength={recoveryPurpose === 'pin' ? 6 : 120}
                    value={recoveryNewSecret}
                    onChange={(e) => setRecoveryNewSecret(e.target.value)}
                    placeholder={recoveryPurpose === 'pin' ? '4–6 digits' : 'Enter new password'}
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                {error ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {error}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {loading ? 'Resetting...' : `Reset ${recoveryPurpose === 'pin' ? 'PIN' : 'Password'}`}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className="block w-full text-center text-xs font-semibold text-slate-600 hover:text-orange-600"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode !== 'login' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className={mode === 'register' ? '' : 'sm:col-span-2'}>
                  <label className="text-xs font-semibold text-slate-600">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                  />
                </div>
                {mode === 'register' ? (
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Username (optional)</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. kampala_buyer"
                      className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <label className="text-xs font-semibold text-slate-600">
                {mode === 'login' ? 'Email or Username' : 'Email Address'}
              </label>
              <input
                type={mode === 'login' ? 'text' : 'email'}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
              />
            </div>

            {mode !== 'login' ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Uganda Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0772 123 456"
                      className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  {mode === 'register' ? (
                    <div>
                      <label className="text-xs font-semibold text-slate-600">City</label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        {UGANDA_CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                {mode === 'register' ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Account Type</label>
                      <select
                        value={accountType}
                        onChange={(e) => setAccountType(e.target.value as AccountType)}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="individual">Individual Buyer</option>
                        <option value="business">Business Buyer</option>
                        <option value="wholesale">Wholesale Buyer</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Country</label>
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="Uganda">Uganda</option>
                        <option value="Kenya">Kenya</option>
                        <option value="Tanzania">Tanzania</option>
                        <option value="Rwanda">Rwanda</option>
                        <option value="South Sudan">South Sudan</option>
                        <option value="International">International</option>
                      </select>
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}

            <div className={mode === 'register' ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : ''}>
              <div>
                <label className="text-xs font-semibold text-slate-600">Password</label>
                <input
                  type="password"
                  required
                  minLength={mode === 'claim_admin' ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                />
              </div>
              {mode === 'register' ? (
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Security PIN (optional)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="4–6 digits"
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              ) : null}
            </div>

            {mode === 'login' ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode('recover');
                    setRecoveryIdentifier(email);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Forgot password or PIN?
                </button>
              </div>
            ) : null}

            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Claim Admin Account'}
            </button>
          </form>
        )}

        <div className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
          <button
            type="button"
            onClick={() => navigate('/become-seller')}
            className="font-semibold text-orange-600 hover:underline"
          >
            Want to sell products? Apply as a seller
          </button>

          {needsAdminSetup && mode !== 'claim_admin' ? (
            <button
              type="button"
              onClick={() => {
                setMode('claim_admin');
                setError(null);
              }}
              className="mt-1 inline-flex items-center justify-center gap-1.5 font-medium text-slate-600 hover:text-orange-600"
            >
              <Shield className="h-3.5 w-3.5" />
              First-run setup: Claim administrator account
            </button>
          ) : mode === 'claim_admin' ? (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="mt-1 font-medium text-slate-600 hover:text-orange-600"
            >
              Back to Sign In
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
