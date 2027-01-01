import { useState } from 'react';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { buildWhatsAppUrl } from '../lib/format.ts';

export function AboutPage() {
  const { settings, navigate } = useApp();
  return (
    <div className="kdm-fade-in mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <p className="text-xs font-semibold text-orange-600">{settings.slogan}</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-neutral-900">
        {settings.aboutHeadline}
      </h1>
      <p className="mt-6 text-base leading-relaxed text-slate-600">{settings.aboutBody}</p>

      <div className="mt-10 grid grid-cols-1 gap-6 border-t border-slate-200 pt-10 sm:grid-cols-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Hybrid Marketplace</h2>
          <p className="mt-2 text-sm text-slate-600">
            Combining Kisakye Official Store inventory with approved partner sellers across Uganda.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-bold text-neutral-900">UGX Mobile Money</h2>
          <p className="mt-2 text-sm text-slate-600">
            Integrated with Ssentezo Wallet API for verified MTN Mobile Money and Airtel Money payments.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Local Support</h2>
          <p className="mt-2 text-sm text-slate-600">
            Direct Kampala-based customer service via WhatsApp, email, and live order tracking.
          </p>
        </div>
      </div>

      <div className="mt-10 flex gap-3">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white"
        >
          Explore Marketplace
        </button>
        <button
          type="button"
          onClick={() => navigate('/become-seller')}
          className="h-11 rounded-xl border border-slate-300 px-6 text-sm font-semibold text-slate-800"
        >
          Become a Seller
        </button>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { settings, showToast } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
      showToast('Message sent! Our team will respond shortly.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="kdm-fade-in mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">Contact Us</h1>
            <p className="mt-2 text-sm text-slate-600">
              Questions about an order, Mobile Money payment, or selling on Kisakye Digital Marketplace? Reach us directly.
            </p>
          </div>
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 text-orange-600" />
              <span>{settings.kampalaAddress}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-orange-600" />
              <span>{settings.supportPhone}</span>
            </div>
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-orange-600" />
              <span>{settings.supportEmail}</span>
            </div>
          </div>
          <a
            href={buildWhatsAppUrl(
              settings.whatsappNumber,
              'Hello Kisakye Digital Marketplace, I need assistance.',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <MessageCircle className="h-4 w-4" />
            Chat on WhatsApp
          </a>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-7 space-y-4 lg:col-span-7">
          <h2 className="text-lg font-bold text-neutral-900">Send a Message</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Your Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3.5 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="tel"
              placeholder="Phone Number (optional)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3.5 text-sm"
            />
            <input
              type="text"
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <textarea
            rows={4}
            required
            placeholder="How can we help?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { settings } = useApp();
  return (
    <div className="kdm-fade-in mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-5 text-sm leading-relaxed text-slate-600">
      <h1 className="text-3xl font-extrabold text-neutral-900">Privacy Policy</h1>
      <p className="text-xs text-slate-400">Last updated: {settings.privacyUpdatedAt}</p>
      <p>
        Kisakye Digital Marketplace collects only the information needed to fulfill orders, verify MTN and Airtel Mobile Money transactions through Ssentezo, operate seller shops, and provide customer support in Uganda.
      </p>
      <p>
        Mobile Money PINs are never collected, viewed, or stored by our servers. All payment prompts and status checks are handled directly over encrypted HTTPS connections with the official Ssentezo Wallet API.
      </p>
      <p>
        Passwords are hashed securely with scrypt and unique cryptographic salts. Contact {settings.supportEmail} for any data correction or deletion request.
      </p>
    </div>
  );
}

export function TermsPage() {
  const { settings } = useApp();
  return (
    <div className="kdm-fade-in mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-5 text-sm leading-relaxed text-slate-600">
      <h1 className="text-3xl font-extrabold text-neutral-900">Terms & Conditions</h1>
      <p className="text-xs text-slate-400">Last updated: {settings.termsUpdatedAt}</p>
      <p>
        All prices displayed on Kisakye Digital Marketplace are denominated in Uganda Shillings (UGX). Orders are confirmed automatically once Ssentezo verifies payment as SUCCEEDED for the exact invoice amount.
      </p>
      <p>
        Third-party sellers must pass administrator approval before publishing listings and must maintain accurate stock counts, honest product descriptions, and responsive fulfillment.
      </p>
      <p>
        Monthly customer and seller subscription plans automatically activate after verified payment and expire at the end of their configured billing period unless renewed.
      </p>
    </div>
  );
}
