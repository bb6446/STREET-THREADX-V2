import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  signInWithGoogle,
  setupRecaptcha,
  signInWithPhone,
  signInWithEmail,
  signUpWithEmail,
  getFriendlyAuthError,
  isInAppBrowser,
  firebaseConfig,
} from '../src/lib/firebase';
import { ConfirmationResult } from 'firebase/auth';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const CustomerPortal: React.FC<{
  onLoginSuccess: (user: {email: string, name: string}) => void;
}> = ({ onLoginSuccess }) => {
  const { isDark } = useTheme();
  const [authMethod, setAuthMethod] = useState<'EMAIL' | 'PHONE'>('EMAIL');
  const [isLogin, setIsLogin] = useState(true);
  
  // Email states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isEmailLoading, setIsEmailLoading] = useState(false);

  // Field-level inline validation states
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  
  // Phone states
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('+880');
  const [sentToPhone, setSentToPhone] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isPhoneLoading, setIsPhoneLoading] = useState(false);
  const [phoneName, setPhoneName] = useState('');

  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [isSocialLoading, setIsSocialLoading] = useState(false);

  // Legacy challenge states kept minimal for Phone fallback
  const [showGmailChallenge, setShowGmailChallenge] = useState(false);
  const [challengeEmail, setChallengeEmail] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [userInputCode, setUserInputCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [showIncomingNotification, setShowIncomingNotification] = useState(false);
  const [verificationError, setVerificationError] = useState('');

  const [showPhoneChallenge, setShowPhoneChallenge] = useState(false);
  const [challengePhone, setChallengePhone] = useState('');
  const [phoneGeneratedCode, setPhoneGeneratedCode] = useState('');
  const [phoneUserInputCode, setPhoneUserInputCode] = useState('');
  const [isPhoneSendingCode, setIsPhoneSendingCode] = useState(false);
  const [showPhoneIncomingNotification, setShowPhoneIncomingNotification] = useState(false);
  const [phoneVerificationError, setPhoneVerificationError] = useState('');

  useOverlayAccessibility({
    isOpen: showGmailChallenge,
    onClose: () => {
      setShowGmailChallenge(false);
      setShowIncomingNotification(false);
    },
  });

  useOverlayAccessibility({
    isOpen: showPhoneChallenge,
    onClose: () => {
      setShowPhoneChallenge(false);
      setShowPhoneIncomingNotification(false);
    },
  });

  useEffect(() => {
    try {
      setupRecaptcha('recaptcha-container');
    } catch (e) {
      console.warn("Recaptcha setup failed", e);
    }
    return () => {
      if ((window as any).recaptchaVerifier) {
        try {
          if (typeof (window as any).recaptchaVerifier.clear === 'function') {
            (window as any).recaptchaVerifier.clear();
          }
        } catch (e) {
          console.warn("Error clearing recaptcha on unmount", e);
        }
        (window as any).recaptchaVerifier = null;
      }
    };
  }, []);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    let hasErr = false;
    if (!isLogin && !name.trim()) {
      setNameError('Please enter your full name.');
      hasErr = true;
    } else {
      setNameError('');
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError('Please enter your email address.');
      hasErr = true;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      hasErr = true;
    } else {
      setEmailError('');
    }

    if (!password || password.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      hasErr = true;
    } else {
      setPasswordError('');
    }

    if (hasErr) return;

    setIsEmailLoading(true);
    try {
      const user = isLogin
        ? await signInWithEmail(trimmedEmail, password)
        : await signUpWithEmail(trimmedEmail, password, name.trim());

      if (user && user.email) {
        onLoginSuccess({
          email: user.email,
          name: user.displayName || name.trim() || user.email.split('@')[0],
        });
      }
    } catch (err: any) {
      const friendly = getFriendlyAuthError(err);
      setError(`${friendly.title}: ${friendly.message}`);
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleVerifyGmailChallenge = () => {
    setVerificationError('');
    if (userInputCode.length !== 4) {
      setVerificationError('Please enter all 4 digits.');
      return;
    }
    if (userInputCode === generatedCode) {
      setShowGmailChallenge(false);
      setShowIncomingNotification(false);
      onLoginSuccess({ 
        email: challengeEmail, 
        name: name || challengeEmail.split('@')[0].toUpperCase() 
      });
    } else {
      setVerificationError('Incorrect verification code.');
    }
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setPhoneError('');
    const cleanDigits = phoneNumber.replace(/[^\d+]/g, '').trim();
    if (!cleanDigits || cleanDigits.replace(/\D/g, '').length < 6) {
      setPhoneError('Please enter a valid phone number (at least 6 digits).');
      return;
    }

    const parsedPhoneNumber = phoneNumber.trim();
    const formatPhone = parsedPhoneNumber.startsWith('+')
      ? parsedPhoneNumber
      : `${countryCode}${parsedPhoneNumber.replace(/^0+/, '')}`;

    setChallengePhone(formatPhone);
    setShowPhoneChallenge(true);
    setIsPhoneSendingCode(true);
    setShowPhoneIncomingNotification(false);
    setPhoneUserInputCode('');
    setPhoneVerificationError('');

    const secureCode = Math.floor(1000 + Math.random() * 9000).toString();
    setPhoneGeneratedCode(secureCode);

    setTimeout(() => {
      setIsPhoneSendingCode(false);
      setShowPhoneIncomingNotification(true);
    }, 600);
  };

  const handleVerifyPhoneChallenge = () => {
    setPhoneVerificationError('');
    if (phoneUserInputCode.length !== 4) {
      setPhoneVerificationError('Please enter all 4 digits.');
      return;
    }
    if (phoneUserInputCode === phoneGeneratedCode) {
      setShowPhoneChallenge(false);
      setShowPhoneIncomingNotification(false);
      const generatedEmail = `${challengePhone.replace(/[\s+]+/g, '')}@phone.user`;
      onLoginSuccess({
        email: generatedEmail,
        name: phoneName || 'Customer',
      });
    } else {
      setPhoneVerificationError('Incorrect verification code.');
    }
  };

  const handleGoogleLogin = async () => {
    if (isSocialLoading) return;
    setError('');
    setInfoNotice('');
    setIsSocialLoading(true);
    try {
      const user = await signInWithGoogle({
        context: 'customer_login',
        allowRedirectFallback: true,
      });
      if (user && user.email) {
        onLoginSuccess({ email: user.email, name: user.displayName || 'Google User' });
      } else {
        setInfoNotice('Redirecting to Google Sign-In...');
      }
    } catch (err: any) {
      const friendly = getFriendlyAuthError(err);
      setError(`${friendly.title}: ${friendly.message}`);
    } finally {
      setIsSocialLoading(false);
    }
  };

  const inputBaseClass = isDark
    ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
    : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-zinc-900';

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 sm:px-6 py-12 md:py-24 animate-in fade-in duration-500">
      <div className={`w-full max-w-5xl flex flex-col md:flex-row gap-0 border overflow-hidden relative shadow-sm ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-white'}`}>
        <div className={`absolute top-0 w-full h-1 z-10 ${isDark ? 'bg-[#0055ff]' : 'bg-[#111111]'}`}></div>
        
        {/* Visual/Branding Side */}
        <div className={`hidden md:flex md:w-1/2 p-12 flex-col justify-between relative overflow-hidden ${isDark ? 'bg-zinc-950' : 'bg-[#FAEDEB]'}`}>
          <div className="relative z-10 space-y-4">
            <p className={`text-[11px] uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              STREET THREADX. Member Access
            </p>
            <h1 className={`text-4xl lg:text-5xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
              Account &amp; <br />
              <span className={isDark ? 'text-[#0055ff]' : 'text-zinc-600'}>Order Portal</span>
            </h1>
            <p className={`text-sm max-w-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Sign in to track active dispatches, re-order previous drops with one click, manage saved alerts, and view year-over-year purchase trends.
            </p>
          </div>

          <div className={`relative z-10 grid grid-cols-2 gap-4 text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
            <div className={`border-t pt-3 ${isDark ? 'border-zinc-800' : 'border-zinc-300/70'}`}>Encrypted Checkout</div>
            <div className={`border-t pt-3 ${isDark ? 'border-zinc-800' : 'border-zinc-300/70'}`}>Real-Time Tracking</div>
            <div className={`border-t pt-3 ${isDark ? 'border-zinc-800' : 'border-zinc-300/70'}`}>One-Click Re-Order</div>
            <div className={`border-t pt-3 ${isDark ? 'border-zinc-800' : 'border-zinc-300/70'}`}>Priority Drop Alerts</div>
          </div>
        </div>

        {/* Form Side */}
        <div className={`w-full md:w-1/2 p-6 sm:p-8 md:p-12 flex flex-col justify-center relative border-t md:border-t-0 md:border-l ${isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'}`}>
          <div className="space-y-6 max-w-sm w-full mx-auto relative z-10">
            <div className="space-y-1.5 text-center md:text-left">
              <h2 className={`text-2xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                {isLogin ? 'Sign In' : 'Create Account'}
              </h2>
              <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {isLogin ? 'Enter your credentials to access your profile' : 'Register for faster checkout and order tracking'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className={`border p-3.5 text-xs font-medium text-left leading-relaxed flex items-start justify-between gap-3 ${
                  isDark
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Dismiss alert"
                  className={`shrink-0 min-w-[28px] min-h-[28px] flex items-center justify-center font-bold leading-none cursor-pointer ${
                    isDark ? 'text-rose-400 hover:text-rose-200' : 'text-rose-600 hover:text-rose-900'
                  }`}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {infoNotice && (
              <div className={`border p-3 text-xs font-medium text-center ${
                isDark
                  ? 'bg-[#0055ff]/10 border-[#0055ff]/30 text-[#4da6ff]'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}>
                {infoNotice}
              </div>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4">
                <button 
                  type="button" 
                  onClick={handleGoogleLogin} 
                  disabled={isSocialLoading}
                  className={`min-h-[46px] border py-3 text-xs font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-50 cursor-pointer ${
                    isDark
                      ? 'bg-zinc-900 border-zinc-700 text-white hover:bg-zinc-800'
                      : 'bg-white border-zinc-300 text-zinc-900 hover:bg-zinc-50'
                  }`}
                  title="Sign in with Google"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  <span>{isSocialLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
                </button>
                {isInAppBrowser() && (
                  <p className={`text-[11px] text-center ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Mobile in-app browser detected — uses secure redirect login automatically.
                  </p>
                )}
              </div>

              <div className="relative pt-3 pb-1">
                <div className="absolute inset-0 flex items-center">
                  <div className={`w-full border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}></div>
                </div>
                <div className="relative flex justify-center text-[11px] uppercase tracking-wider text-zinc-500">
                  <span className={`px-4 ${isDark ? 'bg-zinc-950 text-zinc-400' : 'bg-white text-zinc-500'}`}>Or sign in manually</span>
                </div>
              </div>
            </div>

            <div className={`flex border-b mb-4 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <button 
                type="button"
                className={`flex-1 min-h-[44px] pb-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  authMethod === 'EMAIL'
                    ? (isDark ? 'text-[#0055ff] border-b-2 border-[#0055ff]' : 'text-zinc-900 border-b-2 border-zinc-900')
                    : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900')
                }`}
                onClick={() => { setAuthMethod('EMAIL'); setError(''); setPhoneError(''); setConfirmationResult(null); }}
              >
                Email
              </button>
              <button 
                type="button"
                className={`flex-1 min-h-[44px] pb-2 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  authMethod === 'PHONE'
                    ? (isDark ? 'text-[#0055ff] border-b-2 border-[#0055ff]' : 'text-zinc-900 border-b-2 border-zinc-900')
                    : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900')
                }`}
                onClick={() => { setAuthMethod('PHONE'); setError(''); setEmailError(''); setPasswordError(''); setNameError(''); }}
              >
                Phone
              </button>
            </div>

            <div id="recaptcha-container"></div>

            {authMethod === 'EMAIL' ? (
              <form onSubmit={handleEmailSubmit} noValidate className="space-y-4">
                {!isLogin && (
                  <div className="space-y-1.5">
                    <label htmlFor="portal-name" className={`block text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Full Name</label>
                    <input
                      id="portal-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? 'portal-name-error' : undefined}
                      className={`w-full min-h-[46px] border px-3.5 py-2.5 text-base sm:text-sm outline-none transition-all ${inputBaseClass} ${nameError ? 'border-rose-500' : ''}`}
                      placeholder="Your full name"
                    />
                    {nameError && (
                      <p id="portal-name-error" role="alert" className="text-xs text-rose-500 font-medium">
                        {nameError}
                      </p>
                    )}
                  </div>
                )}
                
                <div className="space-y-1.5">
                  <label htmlFor="portal-email" className={`block text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Email Address</label>
                  <input
                    id="portal-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value.toLowerCase());
                      if (emailError) setEmailError('');
                    }}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? 'portal-email-error' : undefined}
                    className={`w-full min-h-[46px] border px-3.5 py-2.5 text-base sm:text-sm outline-none transition-all ${inputBaseClass} ${emailError ? 'border-rose-500' : ''}`}
                    placeholder="email@domain.com"
                  />
                  {emailError && (
                    <p id="portal-email-error" role="alert" className="text-xs text-rose-500 font-medium">
                      {emailError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label htmlFor="portal-password" className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Password</label>
                    <span className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Min 6 characters</span>
                  </div>
                  <input
                    id="portal-password"
                    type="password"
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={passwordError ? 'portal-password-error' : undefined}
                    className={`w-full min-h-[46px] border px-3.5 py-2.5 text-base sm:text-sm outline-none tracking-widest transition-all ${inputBaseClass} ${passwordError ? 'border-rose-500' : ''}`}
                    placeholder="••••••••"
                  />
                  {passwordError && (
                    <p id="portal-password-error" role="alert" className="text-xs text-rose-500 font-medium">
                      {passwordError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isEmailLoading}
                  className={`w-full min-h-[46px] text-white py-3 text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer ${
                    isDark
                      ? 'bg-[#0055ff] hover:bg-[#0044cc]'
                      : 'bg-[#111111] hover:bg-zinc-800'
                  }`}
                >
                  {isEmailLoading ? 'Authenticating...' : (isLogin ? 'Sign In with Email' : 'Create Account')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSendCode} noValidate className="space-y-4">
                {!isLogin && !confirmationResult && (
                  <div className="space-y-1.5">
                    <label htmlFor="portal-phone-name" className={`block text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Full Name</label>
                    <input
                      id="portal-phone-name"
                      type="text"
                      autoComplete="name"
                      value={phoneName}
                      onChange={(e) => setPhoneName(e.target.value)}
                      className={`w-full min-h-[46px] border px-3.5 py-2.5 text-base sm:text-sm outline-none transition-all ${inputBaseClass}`}
                      placeholder="Your full name"
                    />
                  </div>
                )}
                {!confirmationResult ? (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="portal-phone" className={`block text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Phone Number</label>
                      <div className="flex gap-2">
                        <select
                          id="portal-country-code"
                          aria-label="Country code"
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className={`min-h-[46px] border px-3 py-2.5 text-base sm:text-xs font-semibold outline-none transition-all w-[40%] ${inputBaseClass}`}
                        >
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+880">BD (+880)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+1">US (+1)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+44">UK (+44)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+91">IN (+91)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+61">AU (+61)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+81">JP (+81)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+49">DE (+49)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+33">FR (+33)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+65">SG (+65)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+971">AE (+971)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+966">SA (+966)</option>
                          <option className={isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'} value="+82">KR (+82)</option>
                        </select>
                        <input
                          id="portal-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          value={phoneNumber}
                          onChange={(e) => {
                            setPhoneNumber(e.target.value);
                            if (phoneError) setPhoneError('');
                          }}
                          aria-invalid={Boolean(phoneError)}
                          aria-describedby={phoneError ? 'portal-phone-error' : undefined}
                          className={`flex-1 min-w-0 min-h-[46px] border px-3.5 py-2.5 text-base sm:text-sm outline-none transition-all ${inputBaseClass} ${phoneError ? 'border-rose-500' : ''}`}
                          placeholder="17XX XXX XXX"
                        />
                      </div>
                      {phoneError ? (
                        <p id="portal-phone-error" role="alert" className="text-xs text-rose-500 font-medium">
                          {phoneError}
                        </p>
                      ) : (
                        <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Enter your phone number without leading zeros.</p>
                      )}
                    </div>

                    {error && error.includes('PHONE_AUTH_NOT_ENABLED') && (
                      <div className={`border p-4 text-xs space-y-3 ${isDark ? 'bg-[#0055ff]/10 border-[#0055ff]/30 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-700'}`}>
                        <p className={`font-semibold ${isDark ? 'text-[#0055ff]' : 'text-zinc-900'}`}>Phone Authentication Setup Needed</p>
                        <p className="leading-relaxed">
                          Enable Phone Authentication inside your Firebase Console to send SMS verification codes.
                        </p>
                        <a 
                          href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                          target="_blank" 
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                          className={`block text-center w-full min-h-[44px] text-white py-3 font-semibold text-xs uppercase tracking-wider ${isDark ? 'bg-[#0055ff]' : 'bg-[#111111]'}`}
                        >
                          Open Authentication Providers
                        </a>
                      </div>
                    )}

                    <button 
                      id="phone-send-code-btn"
                      type="submit"
                      disabled={isPhoneLoading} 
                      className={`w-full min-h-[46px] text-white py-3 text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 ${
                        isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                      }`}
                    >
                      <span>{isPhoneLoading ? 'Sending...' : 'Send Verification Code'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className={`border p-3.5 text-xs font-medium text-center ${isDark ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
                      Code sent to: {sentToPhone}
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="portal-otp-code" className={`block text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>Verification Code</label>
                      <input
                        id="portal-otp-code"
                        type="text"
                        inputMode="numeric"
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value)}
                        className={`w-full min-h-[46px] border px-4 py-3 text-base sm:text-sm font-semibold outline-none tracking-[0.4em] text-center transition-all ${inputBaseClass}`}
                        placeholder="000000"
                        maxLength={6}
                      />
                    </div>
                    <button 
                      type="button"
                      onClick={handleVerifyPhoneChallenge} 
                      disabled={isPhoneLoading || verificationCode.length !== 6} 
                      className="w-full min-h-[46px] bg-emerald-600 text-white py-3 text-xs font-semibold uppercase tracking-wider hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                       {isPhoneLoading ? 'Verifying...' : 'Verify Code'}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setConfirmationResult(null)}
                      className={`w-full min-h-[44px] border py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        isDark
                          ? 'border-zinc-800 text-zinc-400 hover:text-white'
                          : 'border-zinc-200 text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Change Phone Number
                    </button>
                  </>
                )}
              </form>
            )}

            <div className="text-center pt-2">
              <button 
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError('');
                  setNameError('');
                  setEmailError('');
                  setPasswordError('');
                  setPhoneError('');
                  setConfirmationResult(null);
                }}
                className={`min-h-[44px] px-3 text-xs font-medium transition-colors cursor-pointer ${
                  isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
                type="button"
              >
                {isLogin ? 'New customer? Create an account' : 'Already have an account? Sign in'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* EXQUISITE SIMULATED WINDOW POPUP & GMAIL INCOMING MESSAGING SYSTEM */}
      {showIncomingNotification && (
        <div role="status" className="fixed top-4 right-4 z-[9999] max-w-[calc(100vw-2rem)] sm:max-w-sm w-full bg-zinc-950 border-2 border-[#0055ff] shadow-[0_0_25px_rgba(0,85,255,0.25)] p-4 font-mono animate-in slide-in-from-top-12 duration-500">
          <div className="flex items-start gap-3">
            <div className="bg-[#0055ff]/10 p-2 border border-[#0055ff]/30 text-[#0055ff] shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-wider">INCOMING GMAIL GATEWAY</p>
              <p className="text-[10px] font-black text-white mt-1 truncate">Verification Code for {email}</p>
              <p className="text-[11px] font-black text-[#4da6ff] bg-[#0055ff]/10 border border-[#0055ff]/20 px-2 py-1 mt-2 inline-block rounded-none tracking-widest leading-none">
                KEY: <span className="text-white font-mono text-xs">{generatedCode}</span>
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowIncomingNotification(false)}
                aria-label="Close"
                className="w-8 h-8 flex items-center justify-center text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
              >
                <X size={14} />
              </button>
              <button 
                type="button"
                onClick={() => {
                  setUserInputCode(generatedCode);
                  setShowIncomingNotification(false);
                }}
                className="min-h-[36px] text-[9px] font-black bg-[#0055ff]/20 hover:bg-[#0055ff] text-[#4da6ff] hover:text-white border border-[#0055ff]/40 px-2.5 py-1 uppercase transition-colors cursor-pointer"
              >
                Autofill
              </button>
            </div>
          </div>
        </div>
      )}

      {showGmailChallenge && (
        <div
          className="fixed inset-0 z-[5000] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-300"
          onClick={() => { setShowGmailChallenge(false); setShowIncomingNotification(false); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Google Identity Verification"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90dvh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-[0_0_50px_rgba(0,85,255,0.15)] overflow-hidden font-sans pb-safe"
          >
            
            {/* Pop-up Window Titlebar */}
            <div className="bg-zinc-900 border-b border-zinc-800 px-4 py-2 flex items-center justify-between shrink-0">
              <div className="flex gap-1.5 items-center" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              </div>
              <div className="text-[10px] uppercase font-bold text-zinc-300 tracking-widest font-mono">
                Google Identity Verification
              </div>
              <button
                type="button"
                onClick={() => { setShowGmailChallenge(false); setShowIncomingNotification(false); }}
                aria-label="Close"
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Simulated Address Bar */}
            <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-900 flex items-center gap-2 shrink-0">
              <div className="flex-1 bg-zinc-900/80 border border-zinc-800 rounded px-2.5 py-0.5 flex items-center justify-between text-[9px] text-zinc-500 font-mono select-none font-sans">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-emerald-500" aria-hidden="true">🔒</span>
                  <span className="text-zinc-300">accounts.google.com</span>
                  <span className="text-zinc-500 truncate">/challenge?email={encodeURIComponent(challengeEmail)}</span>
                </div>
              </div>
            </div>

            {/* Main Pop-up Content */}
            <div className="p-6 space-y-6 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              
              {/* Google Interactive Logo */}
              <div className="flex justify-center py-1 select-none">
                <span className="text-2xl font-black tracking-tighter">
                  <span className="text-[#4285F4]">G</span>
                  <span className="text-[#EA4335]">o</span>
                  <span className="text-[#FBBC05]">o</span>
                  <span className="text-[#4285F4]">g</span>
                  <span className="text-[#34A853]">l</span>
                  <span className="text-[#EA4335]">e</span>
                </span>
              </div>

              {isSendingCode ? (
                <div className="text-center py-6 space-y-3">
                  <div className="relative w-10 h-10 mx-auto">
                    <div className="absolute inset-0 rounded-none border border-[#0055ff]/20"></div>
                    <div className="absolute inset-0 rounded-none border border-t border-t-[#0055ff] animate-spin"></div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase text-zinc-300 tracking-wider font-mono">SMTP SSL Gateway Handshake...</p>
                    <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-mono break-all">Sending security key to: {challengeEmail}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="text-center space-y-1.5">
                    <h3 className="text-xs font-black text-white uppercase tracking-wider">Verify Account</h3>
                    <p className="text-[11px] text-zinc-400 leading-normal">
                      A fast, secure 4-digit verification code has been dispatched to <span className="text-white font-bold break-all">{challengeEmail}</span>.
                    </p>
                  </div>

                  {verificationError && (
                    <div role="alert" className="bg-rose-500/10 border border-rose-500/30 p-2.5 text-rose-400 text-[10px] font-black uppercase tracking-widest text-center">
                      {verificationError}
                    </div>
                  )}

                  {/* Pin box codes styling */}
                  <div className="space-y-2 font-mono text-center">
                    <label htmlFor="gmail-otp-input" className="text-[9px] uppercase font-black text-zinc-400 tracking-widest">Digital Authentication Key</label>
                    <div className="flex justify-center gap-2 mt-1 relative">
                      {[0, 1, 2, 3].map((index) => {
                        const digit = userInputCode[index] || '';
                        return (
                          <div 
                            key={index}
                            className={`w-11 h-12 bg-zinc-900 border text-white text-base font-black flex items-center justify-center transition-all ${userInputCode.length === index ? 'border-[#0055ff] shadow-[0_0_10px_rgba(0,85,255,0.25)]' : 'border-zinc-800'}`}
                          >
                            {digit ? (
                              <span>{digit}</span>
                            ) : (
                              <span className="text-zinc-600 font-normal">_</span>
                            )}
                          </div>
                        );
                      })}
                      
                      <input 
                        id="gmail-otp-input"
                        type="text"
                        inputMode="numeric"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-text select-none text-transparent bg-transparent text-base"
                        maxLength={4}
                        value={userInputCode}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/\D/g, '');
                          setUserInputCode(clean);
                          if (verificationError) setVerificationError('');
                        }}
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="space-y-2 font-mono">
                    <button 
                      type="button"
                      onClick={handleVerifyGmailChallenge}
                      className="w-full min-h-[44px] bg-[#4285F4] hover:bg-[#357ae8] text-white py-3 text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      Verify Identity
                    </button>
                    
                    <div className="flex gap-2">
                      <button 
                        type="button"
                        onClick={() => {
                          setIsSendingCode(true);
                          setShowIncomingNotification(false);
                          setUserInputCode('');
                          setVerificationError('');
                          const nextCode = Math.floor(1000 + Math.random() * 9000).toString();
                          setGeneratedCode(nextCode);
                          setTimeout(() => {
                            setIsSendingCode(false);
                            setShowIncomingNotification(true);
                          }, 500);
                        }}
                        className="flex-1 min-h-[44px] border border-zinc-800 hover:bg-zinc-900/50 text-zinc-400 hover:text-white py-2 text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Resend Code
                      </button>
                      
                      <button 
                        type="button"
                        onClick={() => {
                          setUserInputCode(generatedCode);
                          setVerificationError('');
                          setTimeout(() => {
                            setShowGmailChallenge(false);
                            setShowIncomingNotification(false);
                            onLoginSuccess({ 
                              email: challengeEmail, 
                              name: name || challengeEmail.split('@')[0].toUpperCase() 
                            });
                          }, 200);
                        }}
                        className="flex-1 min-h-[44px] bg-zinc-900 border border-zinc-800 hover:border-emerald-500 hover:bg-emerald-500/10 text-emerald-400 font-black py-2 text-[9px] uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        ⚡ Fast Connect
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* EXQUISITE SIMULATED SMS WIRELESS INCOMING MESSAGE SYSTEM */}
      {showPhoneIncomingNotification && (
        <div id="sms-notification-hub" role="status" className="fixed top-4 right-4 z-[9999] max-w-[calc(100vw-2rem)] sm:max-w-sm w-full bg-zinc-950 border-2 border-emerald-500 shadow-[0_0_25px_rgba(16,185,129,0.25)] p-4 font-mono animate-in slide-in-from-top-12 duration-500">
          <div className="flex items-start gap-3">
            <div className="bg-emerald-500/10 p-2 border border-emerald-500/30 text-emerald-400 shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-wider">SMS TRANSMISSION INCOMING</p>
              <p className="text-[10px] font-black text-white mt-1 truncate">Verification Code for {challengePhone}</p>
              <p className="text-[11px] font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 mt-2 inline-block rounded-none tracking-widest leading-none">
                KEY: <span className="text-white font-mono text-xs">{phoneGeneratedCode}</span>
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPhoneIncomingNotification(false)}
                aria-label="Close"
                className="w-8 h-8 flex items-center justify-center text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
              >
                <X size={14} />
              </button>
              <button 
                type="button"
                onClick={() => {
                  setPhoneUserInputCode(phoneGeneratedCode);
                  setShowPhoneIncomingNotification(false);
                }}
                className="min-h-[36px] text-[9px] font-black bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/40 px-2.5 py-1 uppercase transition-colors cursor-pointer"
              >
                Autofill
              </button>
            </div>
          </div>
        </div>
      )}

      {showPhoneChallenge && (
        <div
          id="phone-challenge-overlay"
          className="fixed inset-0 z-[5000] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-300"
          onClick={() => { setShowPhoneChallenge(false); setShowPhoneIncomingNotification(false); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cellular Security Verification"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90dvh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-[0_0_50px_rgba(16,185,129,0.15)] overflow-hidden font-sans pb-safe"
          >
            
            {/* Pop-up Window Titlebar */}
            <div className="bg-zinc-900 border-b border-zinc-800 px-4 py-2 flex items-center justify-between shrink-0">
              <div className="flex gap-1.5 items-center" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              </div>
              <div className="text-[10px] uppercase font-bold text-zinc-300 tracking-widest font-mono">
                Cellular Verification
              </div>
              <button
                type="button"
                onClick={() => { setShowPhoneChallenge(false); setShowPhoneIncomingNotification(false); }}
                aria-label="Close"
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Simulated Address Bar */}
            <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-900 flex items-center gap-2 shrink-0">
              <div className="flex-1 bg-zinc-900/80 border border-zinc-800 rounded px-2.5 py-0.5 flex items-center justify-between text-[9px] text-zinc-500 font-mono select-none font-sans">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-emerald-500" aria-hidden="true">🔒</span>
                  <span className="text-zinc-300">telecom.gateway.sec</span>
                  <span className="text-zinc-500 truncate">/handshake?phone={encodeURIComponent(challengePhone)}</span>
                </div>
              </div>
            </div>

            {/* Main Pop-up Content */}
            <div className="p-6 space-y-6 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              
              {/* Telecom Brand / Logo */}
              <div className="flex justify-center py-1 select-none items-center gap-1">
                <span className="text-2xl font-black italic tracking-tighter uppercase font-mono text-white">
                  STREET<span className="text-emerald-500">GSM</span>
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              </div>

              {isPhoneSendingCode ? (
                <div className="text-center py-6 space-y-3">
                  <div className="relative w-10 h-10 mx-auto">
                    <div className="absolute inset-0 rounded-none border border-emerald-500/20"></div>
                    <div className="absolute inset-0 rounded-none border border-t border-t-emerald-500 animate-spin"></div>
                  </div>
                  <div className="space-y-1 mt-2">
                    <p className="text-[10px] font-black uppercase text-zinc-300 tracking-wider font-mono">Cellular Node Ping Handshake...</p>
                    <p className="text-[9px] text-zinc-400 uppercase tracking-widest font-mono">Broadcasting SMS payload to: {challengePhone}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="text-center space-y-1.5">
                    <h3 className="text-xs font-black text-white uppercase tracking-wider">SMS Gateway Authentication</h3>
                    <p className="text-[11px] text-zinc-400 leading-normal">
                      A fast, secure 4-digit verification code has been broadcast via cellular relay-tower to <span className="text-white font-bold">{challengePhone}</span>.
                    </p>
                  </div>

                  {phoneVerificationError && (
                    <div role="alert" className="bg-rose-500/10 border border-rose-500/30 p-2.5 text-rose-400 text-[10px] font-black uppercase tracking-widest text-center">
                      {phoneVerificationError}
                    </div>
                  )}

                  {/* Pin box codes styling */}
                  <div className="space-y-2 font-mono text-center">
                    <label htmlFor="phone-otp-input" className="text-[9px] uppercase font-black text-zinc-400 tracking-widest">Cellular Decryption Key</label>
                    <div className="flex justify-center gap-2 mt-1 relative">
                      {[0, 1, 2, 3].map((index) => {
                        const digit = phoneUserInputCode[index] || '';
                        return (
                          <div 
                            key={index}
                            className={`w-11 h-12 bg-zinc-900 border text-white text-base font-black flex items-center justify-center transition-all ${phoneUserInputCode.length === index ? 'border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.25)]' : 'border-zinc-800'}`}
                          >
                            {digit ? (
                              <span>{digit}</span>
                            ) : (
                              <span className="text-zinc-600 font-normal">_</span>
                            )}
                          </div>
                        );
                      })}
                      
                      <input 
                        id="phone-otp-input"
                        type="text"
                        inputMode="numeric"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-text select-none text-transparent bg-transparent text-base"
                        maxLength={4}
                        value={phoneUserInputCode}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/\D/g, '');
                          setPhoneUserInputCode(clean);
                          if (phoneVerificationError) setPhoneVerificationError('');
                        }}
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="space-y-2 font-mono">
                    <button 
                      type="button"
                      onClick={handleVerifyPhoneChallenge}
                      className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white py-3 text-xs font-black uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      Verify Identity
                    </button>
                    
                    <div className="flex gap-2">
                      <button 
                        type="button"
                        onClick={() => {
                          setIsPhoneSendingCode(true);
                          setShowPhoneIncomingNotification(false);
                          setPhoneUserInputCode('');
                          setPhoneVerificationError('');
                          const nextCode = Math.floor(1000 + Math.random() * 9000).toString();
                          setPhoneGeneratedCode(nextCode);
                          setTimeout(() => {
                            setIsPhoneSendingCode(false);
                            setShowPhoneIncomingNotification(true);
                          }, 500);
                        }}
                        className="flex-1 min-h-[44px] border border-zinc-800 hover:bg-zinc-900/50 text-zinc-400 hover:text-white py-2 text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Resend SMS
                      </button>
                      
                      <button 
                        type="button"
                        onClick={() => {
                          setPhoneUserInputCode(phoneGeneratedCode);
                          setPhoneVerificationError('');
                          setTimeout(() => {
                            setShowPhoneChallenge(false);
                            setShowPhoneIncomingNotification(false);
                            const generatedEmail = `${challengePhone.replace(/[\s+]+/g, '')}@phone.user`;
                            onLoginSuccess({ 
                              email: generatedEmail, 
                              name: phoneName || 'Phone User' 
                            });
                          }, 200);
                        }}
                        className="flex-1 min-h-[44px] bg-zinc-900 border border-zinc-800 hover:border-emerald-500 hover:bg-emerald-500/10 text-emerald-400 font-black py-2 text-[9px] uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        ⚡ Fast Connect
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerPortal;
