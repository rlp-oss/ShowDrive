import React, { useState } from 'react';
import { ShieldCheck, X, Send, CheckCircle2, Lock, AlertCircle } from 'lucide-react';
import { User } from '../types';

interface PrivacyContactButtonProps {
  label?: string;
  variant?: 'button' | 'inline' | 'footer';
  topic?: string;
  currentUser?: User | null;
  className?: string;
}

export const PrivacyContactButton: React.FC<PrivacyContactButtonProps> = ({
  label = 'Privacy Contact',
  variant = 'button',
  topic = 'Privacy & Data Request',
  currentUser,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState(currentUser?.username || '');
  const [replyEmail, setReplyEmail] = useState(currentUser?.email || '');
  const [subject, setSubject] = useState(topic);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleOpen = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    setSubmittedRef(null);
    if (currentUser?.username && !name) setName(currentUser.username);
    if (currentUser?.email && !replyEmail) setReplyEmail(currentUser.email);
    setSubject(topic);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setError(null);
    setSubmittedRef(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!replyEmail.trim() || !replyEmail.includes('@')) {
      setError('Please enter a valid return email address so our Privacy Officer can respond.');
      return;
    }
    if (!message.trim() || message.trim().length < 10) {
      setError('Please provide a brief description of your privacy or support inquiry (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/privacy/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() || 'Platform User',
          email: replyEmail.trim(),
          subject: subject.trim() || topic,
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit inquiry right now. Please try again.');
      }
      setSubmittedRef(data.referenceId || 'PRIV-SUBMITTED');
      setMessage('');
    } catch (err: any) {
      setError(err.message || 'Could not submit inquiry right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerClass =
    variant === 'inline'
      ? `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 font-semibold text-xs transition-colors cursor-pointer ${className}`
      : variant === 'footer'
      ? `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/35 text-cyan-300 hover:text-cyan-200 font-semibold text-xs transition-colors cursor-pointer ${className}`
      : `inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-200 font-semibold text-xs transition-colors cursor-pointer ${className}`;

  return (
    <>
      <button type="button" onClick={handleOpen} className={triggerClass}>
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={handleClose}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Privacy &amp; Compliance Contact</h3>
                  <p className="text-[11px] text-slate-400">
                    Encrypted routing to the Designated Privacy Officer (PIPEDA / CASL)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                aria-label="Close Privacy Contact modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5">
              {submittedRef ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-white">Request Routed Securely</h4>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      Your message has been delivered directly to our Privacy Officer. Reference ID:{' '}
                      <span className="font-mono text-cyan-300 font-semibold">{submittedRef}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                    <Lock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <span>
                      Your inquiry is dispatched directly to our Privacy Officer inbox without exposing internal email addresses publicly.
                    </span>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Your Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Default Name"
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs text-white placeholder-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Return Email <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={replyEmail}
                        onChange={(e) => setReplyEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs text-white placeholder-slate-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Inquiry Topic
                    </label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs text-white"
                    >
                      <option value="Privacy & Data Request">Privacy &amp; Personal Data Request (PIPEDA)</option>
                      <option value="Account Deletion / Erasure">Account Deletion / Data Erasure</option>
                      <option value="CASL / Marketing Unsubscribe">CASL / Electronic Message Consent</option>
                      <option value="Billing & Refund Support">Billing &amp; Refund Support</option>
                      <option value="Compliance / Copyright Inquiry">Compliance / Licensing Inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Message <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe your privacy, data access, deletion, or compliance inquiry..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Sending...' : 'Send to Privacy Officer'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
