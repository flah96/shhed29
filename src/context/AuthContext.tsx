import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  RecaptchaVerifier,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection, verifyAdminAccess } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  authError: string | null;
  authNotice: string | null;
  phoneCodeSent: boolean;
  clearMessages: () => void;
  signInAdmin: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  startPhoneSignIn: (phoneNumber: string, containerId: string) => Promise<void>;
  confirmPhoneCode: (code: string) => Promise<void>;
  resetPhoneFlow: () => void;
  signOutAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractAuthCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return error instanceof Error ? error.message : '';
}

function mapAuthError(error: unknown): string {
  const code = extractAuthCode(error);
  if (code.includes('unauthorized-domain')) {
    return 'هذا النطاق غير مضاف في قائمة النطاقات المصرّح بها داخل مشروع المصادقة الصحيح.';
  }
  if (code.includes('popup-blocked')) {
    return 'حظر المتصفح نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة أو أوقف حماية المتصفح مؤقتاً لهذه الصفحة.';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'تم إغلاق نافذة تسجيل الدخول قبل إكمال العملية.';
  }
  if (code.includes('cancelled-popup-request')) {
    return 'تم إلغاء الطلب السابق. اضغط الزر مرة واحدة وانتظر فتح النافذة.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'طريقة الدخول هذه غير مفعّلة بعد داخل مشروع المصادقة الخاص بالموقع.';
  }
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (code.includes('invalid-email')) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (code.includes('invalid-phone-number')) {
    return 'رقم الهاتف غير صحيح. أدخله مع مفتاح الدولة مثل +249 ثم الرقم.';
  }
  if (code.includes('invalid-verification-code')) {
    return 'رمز التحقق غير صحيح. تأكد من الأرقام وأعد المحاولة.';
  }
  if (code.includes('code-expired')) {
    return 'انتهت صلاحية رمز التحقق. اطلب رمزاً جديداً.';
  }
  if (code.includes('too-many-requests')) {
    return 'تم إرسال محاولات كثيرة متتالية. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (code.includes('billing-not-enabled') || code.includes('quota-exceeded')) {
    return 'تم بلوغ الحد المجاني للرسائل النصية أو أن الخدمة تتطلب تفعيل الفوترة.';
  }
  if (code.includes('captcha-check-failed')) {
    return 'تعذر التحقق الأمني للهاتف. أعد تحديث الصفحة وحاول مرة أخرى.';
  }
  if (code.includes('network-request-failed')) {
    return 'تعذر الاتصال بخادم تسجيل الدخول. تحقق من الإنترنت وأعد المحاولة.';
  }
  return 'تعذر إتمام تسجيل الدخول. حاول مرة أخرى أو جرب طريقة دخول بديلة.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<string | null>(null);

  const clearMessages = () => {
    setAuthError(null);
    setAuthNotice(null);
  };

  const cleanupRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore widget cleanup errors
      }
      recaptchaRef.current = null;
      recaptchaContainerRef.current = null;
    }
  };

  const resetPhoneFlow = () => {
    confirmationRef.current = null;
    setPhoneCodeSent(false);
    cleanupRecaptcha();
    clearMessages();
  };

  const evaluateUser = async (
    currentUser: User,
    showDeniedMessage: boolean,
  ): Promise<void> => {
    const hasUnverifiedEmail =
      currentUser.providerData.some((p) => p.providerId === 'password') &&
      Boolean(currentUser.email) &&
      !currentUser.emailVerified;

    if (hasUnverifiedEmail) {
      setUser(currentUser);
      setIsAdmin(false);
      setNeedsEmailVerification(true);
      if (showDeniedMessage) {
        setAuthNotice('يرجى تأكيد بريدك الإلكتروني عبر الرابط المرسل إليك، ثم تحديث الصفحة.');
      }
      return;
    }

    setNeedsEmailVerification(false);
    const result = await verifyAdminAccess();
    if (result === 'authorized') {
      setUser(currentUser);
      setIsAdmin(true);
      setAuthError(null);
    } else if (result === 'denied') {
      await signOut(auth);
      setUser(null);
      setIsAdmin(false);
      if (showDeniedMessage) {
        setAuthError('عذراً، هذا الحساب غير مصرح له بإدارة سدنويا.');
      }
    } else {
      setUser(currentUser);
      setIsAdmin(false);
      setAuthError('تعذر التحقق من صلاحية الحساب بسبب ضعف الاتصال. حاول مرة أخرى.');
    }
  };

  useEffect(() => {
    void testConnection();
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;
      if (!currentUser) {
        setUser(null);
        setIsAdmin(false);
        setNeedsEmailVerification(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      await evaluateUser(currentUser, false);
      if (!active) return;
      setAuthReady(true);
    });
    return () => {
      active = false;
      cleanupRecaptcha();
      unsubscribe();
    };
  }, []);

  const signInAdmin = async () => {
    clearMessages();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await evaluateUser(cred.user, true);
    } catch (error) {
      setAuthError(mapAuthError(error));
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    clearMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await evaluateUser(cred.user, true);
    } catch (error) {
      setAuthError(mapAuthError(error));
    }
  };

  const sendResetPassword = async (email: string) => {
    clearMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('أدخل بريدك الإلكتروني أولاً لنرسل لك رابط استعادة كلمة المرور.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (error) {
      setAuthError(mapAuthError(error));
    }
  };

  const resendVerificationEmail = async () => {
    clearMessages();
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('تم إرسال رابط تأكيد البريد الإلكتروني. افتح بريدك واضغط الرابط ثم أعد الدخول.');
    } catch (error) {
      setAuthError(mapAuthError(error));
    }
  };

  const startPhoneSignIn = async (phoneNumber: string, containerId: string) => {
    clearMessages();
    const cleanPhone = phoneNumber.replace(/\s+/g, '').trim();
    if (!cleanPhone.startsWith('+') || cleanPhone.length < 9) {
      setAuthError('أدخل رقم الهاتف مع مفتاح الدولة (مثلاً +249 ثم الرقم بدون صفر في البداية).');
      return;
    }
    try {
      if (!recaptchaRef.current || recaptchaContainerRef.current !== containerId) {
        cleanupRecaptcha();
        recaptchaRef.current = new RecaptchaVerifier(auth, containerId, {
          size: 'invisible',
        });
        recaptchaContainerRef.current = containerId;
      }
      const confirmation = await signInWithPhoneNumber(
        auth,
        cleanPhone,
        recaptchaRef.current,
      );
      confirmationRef.current = confirmation;
      setPhoneCodeSent(true);
      setAuthNotice('تم إرسال رمز التحقق برسالة نصية إلى هاتفك.');
    } catch (error) {
      cleanupRecaptcha();
      setAuthError(mapAuthError(error));
    }
  };

  const confirmPhoneCode = async (code: string) => {
    clearMessages();
    const cleanCode = code.trim();
    if (!confirmationRef.current) {
      setAuthError('اطلب رمز التحقق أولاً.');
      return;
    }
    if (!cleanCode) {
      setAuthError('أدخل رمز التحقق المكون من 6 أرقام.');
      return;
    }
    try {
      const cred = await confirmationRef.current.confirm(cleanCode);
      confirmationRef.current = null;
      setPhoneCodeSent(false);
      cleanupRecaptcha();
      await evaluateUser(cred.user, true);
    } catch (error) {
      setAuthError(mapAuthError(error));
    }
  };

  const signOutAdmin = async () => {
    clearMessages();
    resetPhoneFlow();
    setIsAdmin(false);
    setNeedsEmailVerification(false);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
