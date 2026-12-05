import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';
import {
  AccessStatus,
  BillingCycle,
  BillingSettings,
  CompedInvite,
  DEFAULT_BILLING_SETTINGS,
  EffectiveAccess,
  PRIMARY_ADMIN_EMAIL,
  UserProfileRecord,
  isDateExpired,
} from '../types/subscription';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [activeInvite, setActiveInvite] = useState<CompedInvite | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [billingSettings, setBillingSettings] = useState<BillingSettings>(DEFAULT_BILLING_SETTINGS);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfileReady(false);
        setProfile(null);
        setActiveInvite(null);
        setIsAdminDoc(false);
      }
    });
    return unsubscribe;
  }, []);

  // Ensure /users/{uid} exists (or migrates v1 doc) and listen to live profile, invites, billing settings & admin record
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;
    const normalizedEmail = (user.email ?? '').trim().toLowerCase();
    const profilePath = `users/${uid}`;

    async function ensureUserProfile() {
      try {
        const ref = doc(db, 'users', uid);
        const snap = await getDoc(ref);
        const safeName =
          (user?.displayName || normalizedEmail.split('@')[0] || 'Usuário Tudo em Dia')
            .trim()
            .slice(0, 100) || 'Usuário';

        if (!snap.exists()) {
          await setDoc(ref, {
            uid,
            displayName: safeName,
            email: normalizedEmail || `${uid}@users.tudoemdia.app`,
            plan: 'free',
            accessStatus: 'free',
            billingCycle: 'none',
            compedNote: '',
            expiresAt: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          // One-time upgrade for pre-existing v1 user documents
          if (!('accessStatus' in data) && normalizedEmail) {
            await updateDoc(ref, {
              displayName: String(data.displayName || safeName).slice(0, 100),
              email: normalizedEmail,
              accessStatus: 'free',
              billingCycle: 'none',
              compedNote: '',
              expiresAt: '',
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, profilePath);
      }
    }

    void ensureUserProfile();

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setProfile({
          uid: String(d.uid ?? uid),
          displayName: String(d.displayName ?? user.displayName ?? 'Usuário'),
          email: String(d.email ?? normalizedEmail),
          plan: d.plan === 'pro' ? 'pro' : 'free',
          accessStatus: (d.accessStatus as AccessStatus) ?? 'free',
          billingCycle: (d.billingCycle as BillingCycle) ?? 'none',
          compedNote: String(d.compedNote ?? ''),
          expiresAt: String(d.expiresAt ?? ''),
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, profilePath);
      },
    );

    const unsubBilling = onSnapshot(
      doc(db, 'app_settings', 'billing'),
      (snap) => {
        if (!snap.exists()) {
          setBillingSettings(DEFAULT_BILLING_SETTINGS);
          return;
        }
        const d = snap.data();
        setBillingSettings({
          monthlyPrice: Number(d.monthlyPrice ?? DEFAULT_BILLING_SETTINGS.monthlyPrice),
          annualPrice: Number(d.annualPrice ?? DEFAULT_BILLING_SETTINGS.annualPrice),
          pixKey: String(d.pixKey ?? ''),
          pixBeneficiary: String(d.pixBeneficiary ?? DEFAULT_BILLING_SETTINGS.pixBeneficiary),
          supportContact: String(d.supportContact ?? DEFAULT_BILLING_SETTINGS.supportContact),
          freeTxLimit: Number(d.freeTxLimit ?? DEFAULT_BILLING_SETTINGS.freeTxLimit),
          freeScanLimit: Number(d.freeScanLimit ?? DEFAULT_BILLING_SETTINGS.freeScanLimit),
        });
      },
      () => {
        // Keep safe defaults if billing settings doc has not been created yet
        setBillingSettings(DEFAULT_BILLING_SETTINGS);
      },
    );

    let unsubInvite = () => {};
    if (normalizedEmail && user.emailVerified) {
      const inviteQuery = query(
        collection(db, 'comped_invites'),
        where('email', '==', normalizedEmail),
        limit(5),
      );
      unsubInvite = onSnapshot(
        inviteQuery,
        (snap) => {
          const valid = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                email: String(data.email ?? ''),
                note: String(data.note ?? ''),
                expiresAt: String(data.expiresAt ?? ''),
                active: Boolean(data.active),
                grantedBy: String(data.grantedBy ?? ''),
              } satisfies CompedInvite;
            })
            .find((inv) => inv.active && !isDateExpired(inv.expiresAt));
          setActiveInvite(valid ?? null);
        },
        () => {
          setActiveInvite(null);
        },
      );
    }

    let unsubAdmin = () => {};
    if (user.emailVerified) {
      unsubAdmin = onSnapshot(
        doc(db, 'admins', uid),
        (snap) => {
          setIsAdminDoc(snap.exists());
        },
        () => {
          setIsAdminDoc(false);
        },
      );
    }

    return () => {
      cancelled = true;
      unsubProfile();
      unsubBilling();
      unsubInvite();
      unsubAdmin();
    };
  }, [authReady, user]);

  const access = useMemo<EffectiveAccess>(() => {
    const normalizedEmail = (user?.email ?? '').trim().toLowerCase();
    const isAdmin = Boolean(
      user?.emailVerified && (normalizedEmail === PRIMARY_ADMIN_EMAIL || isAdminDoc),
    );

    const profileComped = Boolean(
      profile && profile.accessStatus === 'comped' && !isDateExpired(profile.expiresAt),
    );
    const inviteComped = Boolean(activeInvite && activeInvite.active && !isDateExpired(activeInvite.expiresAt));
    const isComped = profileComped || inviteComped;

    const isPaid = Boolean(
      profile &&
        profile.plan === 'pro' &&
        profile.accessStatus === 'active' &&
        !isDateExpired(profile.expiresAt),
    );

    const isPro = isAdmin || isComped || isPaid;

    let tierLabel = 'Plano Gratuito';
    if (isAdmin) {
      tierLabel = 'Administrador · Acesso total';
    } else if (isComped) {
      tierLabel = 'Pro · Brinde VIP';
    } else if (isPaid) {
      tierLabel = profile?.billingCycle === 'annual' ? 'Plano Pro Anual' : 'Plano Pro Mensal';
    } else if (profile?.accessStatus === 'pending_payment') {
      tierLabel = 'Pagamento em análise';
    }

    const expiresAt = profileComped
      ? profile?.expiresAt ?? ''
      : inviteComped
        ? activeInvite?.expiresAt ?? ''
        : profile?.expiresAt ?? '';

    const compedNote = profileComped
      ? profile?.compedNote ?? ''
      : inviteComped
        ? activeInvite?.note ?? ''
        : '';

    return {
      isAdmin,
      isPro,
      isComped,
      isPaid,
      tierLabel,
      accessStatus: isComped ? 'comped' : isPaid ? 'active' : profile?.accessStatus ?? 'free',
      billingCycle: isComped
        ? expiresAt
          ? 'monthly'
          : 'lifetime'
        : profile?.billingCycle ?? 'none',
      expiresAt,
      compedNote,
    };
  }, [user, isAdminDoc, profile, activeInvite]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou a janela de login. Permita pop-ups e tente novamente.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Este domínio ainda não foi autorizado no Firebase. Adicione-o em Authentication > Settings > Authorized domains.',
        );
      } else {
        setAuthError('Não foi possível entrar com o Google agora. Tente novamente.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  return {
    user,
    profile,
    access,
    billingSettings,
    authReady,
    profileReady,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
  };
}
