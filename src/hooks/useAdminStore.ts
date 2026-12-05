import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  AccessStatus,
  BillingCycle,
  BillingSettings,
  CompedInvite,
  SubscriptionRequest,
  UserProfileRecord,
  addDaysISO,
} from '../types/subscription';

function safeIdFromEmail(email: string): string {
  const cleaned = email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-z0-9_-]/g, '_');
  return `inv_${cleaned}`.slice(0, 120);
}

function sanitizeOptionalDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

export function useAdminStore(enabled: boolean, adminEmail: string) {
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [invites, setInvites] = useState<CompedInvite[]>([]);
  const [requests, setRequests] = useState<SubscriptionRequest[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setUsers([]);
      setInvites([]);
      setRequests([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let doneCount = 0;
    const markDone = () => {
      doneCount += 1;
      if (doneCount >= 3) setLoading(false);
    };

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (snap) => {
        const list: UserProfileRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid ?? d.id),
            displayName: String(data.displayName ?? 'Usuário'),
            email: String(data.email ?? ''),
            plan: data.plan === 'pro' ? 'pro' : 'free',
            accessStatus: (data.accessStatus as AccessStatus) ?? 'free',
            billingCycle: (data.billingCycle as BillingCycle) ?? 'none',
            compedNote: String(data.compedNote ?? ''),
            expiresAt: String(data.expiresAt ?? ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
        setUsers(list);
        markDone();
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'users');
      },
    );

    const unsubInvites = onSnapshot(
      query(collection(db, 'comped_invites'), limit(200)),
      (snap) => {
        const list: CompedInvite[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            email: String(data.email ?? ''),
            note: String(data.note ?? ''),
            expiresAt: String(data.expiresAt ?? ''),
            active: Boolean(data.active),
            grantedBy: String(data.grantedBy ?? ''),
          };
        });
        list.sort((a, b) => a.email.localeCompare(b.email));
        setInvites(list);
        markDone();
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'comped_invites');
      },
    );

    const unsubRequests = onSnapshot(
      query(collection(db, 'subscription_requests'), limit(100)),
      (snap) => {
        const list: SubscriptionRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            id: d.id,
            userId: String(data.userId ?? ''),
            userEmail: String(data.userEmail ?? ''),
            userName: String(data.userName ?? 'Usuário'),
            planCycle: data.planCycle === 'annual' ? 'annual' : 'monthly',
            amount: Number(data.amount ?? 0),
            paymentMethod: data.paymentMethod === 'stripe' ? 'stripe' : 'pix',
            payerNote: String(data.payerNote ?? ''),
            status:
              data.status === 'approved'
                ? 'approved'
                : data.status === 'rejected'
                  ? 'rejected'
                  : 'pending',
            adminNote: String(data.adminNote ?? ''),
            createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : 0,
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setRequests(list);
        markDone();
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'subscription_requests');
      },
    );

    return () => {
      unsubUsers();
      unsubInvites();
      unsubRequests();
    };
  }, [enabled]);

  const grantCompedToUser = useCallback(
    async (target: UserProfileRecord, note: string, expiresAt: string) => {
      const cleanDate = sanitizeOptionalDate(expiresAt);
      const cleanNote = note.trim().slice(0, 160) || 'Brinde aprovado pelo administrador';
      const path = `users/${target.uid}`;
      try {
        await updateDoc(doc(db, 'users', target.uid), {
          plan: 'pro',
          accessStatus: 'comped',
          billingCycle: cleanDate ? 'monthly' : 'lifetime',
          compedNote: cleanNote,
          expiresAt: cleanDate,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const activatePaidUser = useCallback(
    async (target: UserProfileRecord, cycle: 'monthly' | 'annual', note = '') => {
      const expiresAt = addDaysISO(cycle === 'annual' ? 365 : 30);
      const path = `users/${target.uid}`;
      try {
        await updateDoc(doc(db, 'users', target.uid), {
          plan: 'pro',
          accessStatus: 'active',
          billingCycle: cycle,
          compedNote: note.trim().slice(0, 160),
          expiresAt,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const revokeUserAccess = useCallback(async (target: UserProfileRecord) => {
    const path = `users/${target.uid}`;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        plan: 'free',
        accessStatus: 'free',
        billingCycle: 'none',
        compedNote: '',
        expiresAt: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const createCompedInvite = useCallback(
    async (rawEmail: string, note: string, expiresAt: string) => {
      const normalized = rawEmail.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
        throw new Error('Informe um e-mail válido.');
      }
      const inviteId = safeIdFromEmail(normalized);
      const cleanDate = sanitizeOptionalDate(expiresAt);
      const cleanNote = note.trim().slice(0, 160) || 'Brinde VIP liberado';
      const existingInvite = invites.find((i) => i.id === inviteId || i.email === normalized);
      const path = `comped_invites/${inviteId}`;

      try {
        if (existingInvite) {
          await updateDoc(doc(db, 'comped_invites', existingInvite.id), {
            note: cleanNote,
            expiresAt: cleanDate,
            active: true,
            grantedBy: adminEmail.toLowerCase(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'comped_invites', inviteId), {
            email: normalized,
            note: cleanNote,
            expiresAt: cleanDate,
            active: true,
            grantedBy: adminEmail.toLowerCase(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Also immediately upgrade the matching user doc if they already signed in before
        const matchedUser = users.find((u) => u.email.toLowerCase() === normalized);
        if (matchedUser) {
          await grantCompedToUser(matchedUser, cleanNote, cleanDate);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [adminEmail, invites, users, grantCompedToUser],
  );

  const toggleCompedInvite = useCallback(
    async (invite: CompedInvite, nextActive: boolean) => {
      const path = `comped_invites/${invite.id}`;
      try {
        await updateDoc(doc(db, 'comped_invites', invite.id), {
          note: invite.note,
          expiresAt: invite.expiresAt,
          active: nextActive,
          grantedBy: adminEmail.toLowerCase(),
          updatedAt: serverTimestamp(),
        });
        const matchedUser = users.find((u) => u.email.toLowerCase() === invite.email.toLowerCase());
        if (matchedUser && !nextActive && matchedUser.accessStatus === 'comped') {
          await revokeUserAccess(matchedUser);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [adminEmail, users, revokeUserAccess],
  );

  const deleteCompedInvite = useCallback(
    async (invite: CompedInvite) => {
      const path = `comped_invites/${invite.id}`;
      try {
        await deleteDoc(doc(db, 'comped_invites', invite.id));
        const matchedUser = users.find((u) => u.email.toLowerCase() === invite.email.toLowerCase());
        if (matchedUser && matchedUser.accessStatus === 'comped') {
          await revokeUserAccess(matchedUser);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [users, revokeUserAccess],
  );

  const approveSubscriptionRequest = useCallback(
    async (req: SubscriptionRequest, adminNote = 'Pagamento confirmado') => {
      const expiresAt = addDaysISO(req.planCycle === 'annual' ? 365 : 30);
      const batch = writeBatch(db);
      batch.update(doc(db, 'subscription_requests', req.id), {
        status: 'approved',
        adminNote: adminNote.trim().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', req.userId), {
        plan: 'pro',
        accessStatus: 'active',
        billingCycle: req.planCycle,
        compedNote: '',
        expiresAt,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `subscription_requests/${req.id}`);
      }
    },
    [],
  );

  const rejectSubscriptionRequest = useCallback(
    async (req: SubscriptionRequest, adminNote = 'Pagamento não identificado') => {
      try {
        await updateDoc(doc(db, 'subscription_requests', req.id), {
          status: 'rejected',
          adminNote: adminNote.trim().slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `subscription_requests/${req.id}`);
      }
    },
    [],
  );

  const saveBillingSettings = useCallback(async (next: BillingSettings) => {
    const path = 'app_settings/billing';
    try {
      await setDoc(doc(db, 'app_settings', 'billing'), {
        monthlyPrice: Math.max(0, Math.min(100000, Math.round(next.monthlyPrice * 100) / 100)),
        annualPrice: Math.max(0, Math.min(1000000, Math.round(next.annualPrice * 100) / 100)),
        pixKey: next.pixKey.trim().slice(0, 120),
        pixBeneficiary: next.pixBeneficiary.trim().slice(0, 100),
        supportContact: next.supportContact.trim().slice(0, 120),
        freeTxLimit: Math.max(1, Math.min(10000, Math.round(next.freeTxLimit))),
        freeScanLimit: Math.max(0, Math.min(1000, Math.round(next.freeScanLimit))),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, []);

  return {
    users,
    invites,
    requests,
    loading,
    grantCompedToUser,
    activatePaidUser,
    revokeUserAccess,
    createCompedInvite,
    toggleCompedInvite,
    deleteCompedInvite,
    approveSubscriptionRequest,
    rejectSubscriptionRequest,
    saveBillingSettings,
  };
}
