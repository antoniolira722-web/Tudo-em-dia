import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfileReady(false);
      }
    });
    return unsubscribe;
  }, []);

  // Ensure the parent /users/{uid} document exists before subcollection writes
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;
    const profilePath = `users/${uid}`;

    async function ensureUserProfile() {
      try {
        const ref = doc(db, 'users', uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const safeName = (user?.displayName || 'Usuário Tudo em Dia').trim().slice(0, 100) || 'Usuário';
          await setDoc(ref, {
            uid,
            displayName: safeName,
            plan: 'free',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, profilePath);
      }
    }

    void ensureUserProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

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
    authReady,
    profileReady,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
  };
}
