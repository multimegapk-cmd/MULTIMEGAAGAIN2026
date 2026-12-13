import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

interface AdminAuthScreenProps {
  setupRequired: boolean;
  backendError?: string | null;
  onAuthenticated: (token: string, admin: { id: number; email: string; role: string }) => void;
}

export const AdminAuthScreen: React.FC<AdminAuthScreenProps> = ({
  setupRequired,
  backendError,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (setupRequired && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = setupRequired ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const text = await res.text();
      let data: { error?: string; token?: string; admin?: { id: number; email: string; role: string } } = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          'Backend API (/api/*) is not responding. Ensure the server or serverless API adapter is deployed and running.',
        );
      }
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      if (!data.token || !data.admin) {
        throw new Error('Authentication response was incomplete.');
      }
      onAuthenticated(data.token, data.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-xl p-7 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-lg bg-[#111827] text-white flex items-center justify-center">
            {setupRequired ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="font-display text-xl font-extrabold text-[#111827]">
            {setupRequired
              ? 'Initial Administrator Setup'
              : 'MULTI MEGA Admin Console'}
          </h1>
          <p className="text-sm text-[#6B7280]">
            {setupRequired
              ? 'Create your private administrator account. Once configured, public setup is permanently locked.'
              : 'Sign in with your administrator credentials to manage products, sales, orders, and site settings.'}
          </p>
        </div>

        {(backendError || error) && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 leading-relaxed">
            {error || backendError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              Administrator Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@multimega.pk"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              Password {setupRequired && '(min. 8 characters)'}
            </label>
            <input
              type="password"
              required
              minLength={setupRequired ? 8 : 1}
              autoComplete={setupRequired ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>

          {setupRequired && (
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : setupRequired
                ? 'Create Administrator Account'
                : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
};
