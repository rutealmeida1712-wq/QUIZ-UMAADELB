import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { createUserWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import {
  auth,
  db,
  disposeSecondaryApp,
  getSecondaryAuth,
  getTodayDateKeyAcre,
  handleFirestoreError,
  OperationType,
  sanitizeUsername,
  toIdSlug,
  usernameToAuthEmail,
} from './firebase';
import { SEED_ANNOUNCEMENTS, SEED_QUESTIONS } from './seedData';
import {
  isBootstrapAdminEmail,
  DEFAULT_SETTINGS,
  QUESTION_TIME_SECONDS,
  calculateQuestionScore,
  roundPoints,
  type Announcement,
  type AppSettings,
  type Challenge,
  type LeaderboardEntry,
  type Question,
  type Submission,
  type UserGroup,
  type UserProfile,
} from '../types';

// ---- Clean helpers to omit undefined values ----
function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

// ---- Settings ----
export async function fetchAppSettings(): Promise<AppSettings> {
  const path = 'settings/app';
  try {
    const snap = await getDoc(doc(db, 'settings', 'app'));
    if (snap.exists()) {
      return snap.data() as AppSettings;
    }
    return { ...DEFAULT_SETTINGS, updatedAt: null };
  } catch (err) {
    // Non-fatal fallback for unauthenticated public landing if doc absent
    console.warn('Configurações padrão utilizadas:', path, err);
    return { ...DEFAULT_SETTINGS, updatedAt: null };
  }
}

export async function saveAppSettings(
  data: Omit<AppSettings, 'updatedAt'>
): Promise<void> {
  const path = 'settings/app';
  try {
    const payload = stripUndefined({
      orgName: data.orgName.trim().slice(0, 120),
      orgSubtitle: (data.orgSubtitle || '').trim().slice(0, 180),
      slogan: data.slogan.trim().slice(0, 100),
      verseText: (data.verseText || '').trim().slice(0, 400),
      verseRef: (data.verseRef || '').trim().slice(0, 80),
      easyPoints: Math.max(1, Math.min(100, Math.round(data.easyPoints))),
      mediumPoints: Math.max(1, Math.min(200, Math.round(data.mediumPoints))),
      hardPoints: Math.max(1, Math.min(300, Math.round(data.hardPoints))),
      defaultShowAnswers: data.defaultShowAnswers,
      registrationOpen: Boolean(data.registrationOpen),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'settings', 'app'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---- User Profile & Admin Check ----
export async function checkIsAdminUser(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (emailVerified && isBootstrapAdminEmail(email)) return true;
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
  photoURL: string | null;
}): Promise<{ profile: UserProfile; isAdmin: boolean }> {
  const userPath = `users/${firebaseUser.uid}`;
  const isBootstrap =
    firebaseUser.emailVerified && isBootstrapAdminEmail(firebaseUser.email);

  let existingProfile: UserProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (snap.exists()) {
      existingProfile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (existingProfile) {
    const adminFlag = await checkIsAdminUser(
      firebaseUser.uid,
      firebaseUser.email,
      firebaseUser.emailVerified
    );
    // Ensure leaderboard doc exists for legacy/manual users (non-fatal on login)
    try {
      const lbSnap = await getDoc(doc(db, 'leaderboard', firebaseUser.uid));
      if (!lbSnap.exists()) {
        await setDoc(
          doc(db, 'leaderboard', firebaseUser.uid),
          stripUndefined({
            uid: existingProfile.uid,
            displayName: existingProfile.displayName,
            username: existingProfile.username,
            group: existingProfile.group,
            photoURL: existingProfile.photoURL || '',
            totalPoints: 0,
            totalCorrect: 0,
            totalAnswered: 0,
            daysParticipated: 0,
            streak: 0,
            hidden: false,
            updatedAt: serverTimestamp(),
          })
        );
      }
    } catch (err) {
      console.warn('Não foi possível sincronizar o registro no ranking ao entrar:', err);
    }
    return { profile: existingProfile, isAdmin: adminFlag || existingProfile.role === 'admin' };
  }

  if (!firebaseUser.emailVerified) {
    throw new Error('Seu e-mail precisa estar verificado na conta Google para acessar a plataforma.');
  }

  // First-time sign-in creation
  const baseName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Participante')
    .trim()
    .slice(0, 80);
  const safeName = baseName.length >= 2 ? baseName : 'Participante';
  const username = sanitizeUsername(firebaseUser.email?.split('@')[0] || safeName);

  const profilePayload = stripUndefined({
    uid: firebaseUser.uid,
    displayName: safeName,
    username,
    email: (firebaseUser.email || '').slice(0, 160),
    group: (isBootstrap ? 'Liderança' : 'Jovens') as UserGroup,
    bio: '',
    photoURL: (firebaseUser.photoURL || '').slice(0, 500),
    role: isBootstrap ? 'admin' : 'participant',
    blocked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const lbPayload = stripUndefined({
    uid: firebaseUser.uid,
    displayName: safeName,
    username,
    group: (isBootstrap ? 'Liderança' : 'Jovens') as UserGroup,
    photoURL: (firebaseUser.photoURL || '').slice(0, 500),
    totalPoints: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    daysParticipated: 0,
    streak: 0,
    hidden: false,
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', firebaseUser.uid), profilePayload);
    batch.set(doc(db, 'leaderboard', firebaseUser.uid), lbPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  return {
    profile: {
      uid: firebaseUser.uid,
      displayName: safeName,
      username,
      email: firebaseUser.email || '',
      group: isBootstrap ? 'Liderança' : 'Jovens',
      bio: '',
      photoURL: firebaseUser.photoURL || '',
      role: isBootstrap ? 'admin' : 'participant',
      blocked: false,
      createdAt: null,
      updatedAt: null,
    },
    isAdmin: isBootstrap,
  };
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName: string;
    username: string;
    group: UserGroup;
    bio: string;
    photoURL?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = updates.displayName.trim().slice(0, 80);
  const cleanUsername = sanitizeUsername(updates.username);
  const cleanBio = updates.bio.trim().slice(0, 240);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: cleanName,
      username: cleanUsername,
      group: updates.group,
      bio: cleanBio,
      photoURL: (updates.photoURL || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      displayName: cleanName,
      username: cleanUsername,
      group: updates.group,
      photoURL: (updates.photoURL || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnPresence(uid: string, isOnline: boolean): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal: presence errors should not interrupt quiz usage
    console.warn('Falha ao atualizar presença:', err);
  }
}

// ---- Admin: User Management ----
export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'users'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as UserProfile)
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Erro ao sincronizar presença de usuários:', err);
    }
  );
}

export async function adminUpdateUser(
  user: UserProfile,
  patch: Partial<Pick<UserProfile, 'displayName' | 'username' | 'group' | 'role' | 'blocked' | 'bio'>>
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const batch = writeBatch(db);
    const nextName = (patch.displayName ?? user.displayName).trim().slice(0, 80);
    const nextUsername = sanitizeUsername(patch.username ?? user.username);
    const nextGroup = patch.group ?? user.group;
    const nextRole = patch.role ?? user.role;
    const nextBlocked = patch.blocked ?? user.blocked;

    batch.update(doc(db, 'users', user.uid), {
      displayName: nextName,
      username: nextUsername,
      group: nextGroup,
      bio: (patch.bio ?? user.bio ?? '').trim().slice(0, 240),
      role: nextRole,
      blocked: nextBlocked,
      updatedAt: serverTimestamp(),
    });

    const lbRef = doc(db, 'leaderboard', user.uid);
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      batch.update(lbRef, {
        displayName: nextName,
        username: nextUsername,
        group: nextGroup,
        hidden: nextBlocked,
        updatedAt: serverTimestamp(),
      });
    }

    if (nextRole === 'admin') {
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        grantedAt: serverTimestamp(),
      });
    } else if (!isBootstrapAdminEmail(user.email)) {
      batch.delete(doc(db, 'admins', user.uid));
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminCreateManualUser(data: {
  displayName: string;
  username: string;
  email: string;
  group: UserGroup;
  role?: 'participant' | 'admin';
}): Promise<string> {
  const uid = toIdSlug('membro');
  const cleanName = data.displayName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Informe um nome completo com pelo menos 2 caracteres.');
  }
  const cleanEmail = data.email.trim().toLowerCase().slice(0, 160);
  if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
    throw new Error('Informe um endereço de e-mail válido.');
  }
  const cleanUsername = sanitizeUsername(data.username || cleanEmail.split('@')[0] || cleanName);
  const role: 'participant' | 'admin' = data.role === 'admin' ? 'admin' : 'participant';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      uid,
      displayName: cleanName,
      username: cleanUsername,
      email: cleanEmail,
      group: data.group,
      bio: 'Cadastro realizado pela liderança.',
      photoURL: '',
      role,
      blocked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', uid), {
      uid,
      displayName: cleanName,
      username: cleanUsername,
      group: data.group,
      photoURL: '',
      totalPoints: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      daysParticipated: 0,
      streak: 0,
      hidden: false,
      updatedAt: serverTimestamp(),
    });
    if (role === 'admin') {
      batch.set(doc(db, 'admins', uid), {
        uid,
        grantedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return uid;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

export async function adminCreateUserWithPassword(data: {
  displayName: string;
  username: string;
  password: string;
  email?: string;
  group: UserGroup;
  role?: 'participant' | 'admin';
}): Promise<{ uid: string; username: string; authEmail: string }> {
  const cleanName = data.displayName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Informe um nome completo com pelo menos 2 caracteres.');
  }
  const cleanUsername = sanitizeUsername(data.username);
  if (cleanUsername.length < 2) {
    throw new Error('Informe um nome de usuário válido (mínimo 2 caracteres).');
  }
  const cleanPassword = data.password;
  if (cleanPassword.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  const rawEmail = (data.email || '').trim().toLowerCase();
  const authEmail = usernameToAuthEmail(cleanUsername);
  const profileEmail = rawEmail && rawEmail.includes('@')
    ? rawEmail.slice(0, 160)
    : authEmail;
  const role: 'participant' | 'admin' = data.role === 'admin' ? 'admin' : 'participant';

  const secondaryAuth = await getSecondaryAuth();
  let newUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, cleanPassword);
    newUid = cred.user.uid;
  } finally {
    try {
      await firebaseSignOut(secondaryAuth);
    } catch {
      // ignore sign-out error on secondary instance
    }
    await disposeSecondaryApp();
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', newUid), {
      uid: newUid,
      displayName: cleanName,
      username: cleanUsername,
      email: profileEmail,
      group: data.group,
      bio: 'Cadastro realizado pela liderança.',
      photoURL: '',
      role,
      blocked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', newUid), {
      uid: newUid,
      displayName: cleanName,
      username: cleanUsername,
      group: data.group,
      photoURL: '',
      totalPoints: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      daysParticipated: 0,
      streak: 0,
      hidden: false,
      updatedAt: serverTimestamp(),
    });
    if (role === 'admin') {
      batch.set(doc(db, 'admins', newUid), {
        uid: newUid,
        grantedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { uid: newUid, username: cleanUsername, authEmail };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${newUid}`);
  }
}

export async function adminDeleteUser(
  uid: string,
  options?: { deleteSubmissions?: boolean }
): Promise<{ deletedSubmissions: number }> {
  try {
    const shouldDeleteSubs = options?.deleteSubmissions ?? true;
    const subDocs = shouldDeleteSubs
      ? (
          await getDocs(
            query(collection(db, 'submissions'), where('userId', '==', uid), limit(400))
          )
        ).docs
      : [];

    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid));
    batch.delete(doc(db, 'leaderboard', uid));

    if (isBootstrapAdminEmail(auth.currentUser?.email) && uid !== auth.currentUser?.uid) {
      batch.delete(doc(db, 'admins', uid));
    }

    subDocs.forEach((d) => {
      batch.delete(d.ref);
    });

    await batch.commit();
    return { deletedSubmissions: subDocs.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// ---- Leaderboard ----
export async function fetchLeaderboard(isAdminView = false): Promise<LeaderboardEntry[]> {
  try {
    const q = isAdminView
      ? query(collection(db, 'leaderboard'), limit(200))
      : query(collection(db, 'leaderboard'), where('hidden', '==', false), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .sort(
        (a, b) =>
          b.totalPoints - a.totalPoints ||
          b.totalCorrect - a.totalCorrect ||
          b.daysParticipated - a.daysParticipated ||
          a.displayName.localeCompare(b.displayName, 'pt-BR')
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard');
  }
}

export async function adminUpdateLeaderboardScore(
  entry: {
    uid: string;
    displayName: string;
    username: string;
    group: UserGroup;
    photoURL?: string;
    hidden?: boolean;
  },
  updates: {
    totalPoints: number;
    totalCorrect: number;
    totalAnswered: number;
    daysParticipated: number;
    streak: number;
    hidden: boolean;
  }
): Promise<void> {
  const path = `leaderboard/${entry.uid}`;
  const clampInt = (v: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(Number.isFinite(v) ? v : 0)));
  const safePoints = roundPoints(
    Math.max(0, Math.min(1000000, Number.isFinite(updates.totalPoints) ? updates.totalPoints : 0))
  );
  const safeCorrect = clampInt(updates.totalCorrect, 100000);
  const safeAnswered = clampInt(updates.totalAnswered, 100000);
  const safeDays = clampInt(updates.daysParticipated, 10000);
  const safeStreak = clampInt(updates.streak, 10000);
  const safeHidden = Boolean(updates.hidden);

  try {
    const ref = doc(db, 'leaderboard', entry.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        totalPoints: safePoints,
        totalCorrect: safeCorrect,
        totalAnswered: safeAnswered,
        daysParticipated: safeDays,
        streak: safeStreak,
        hidden: safeHidden,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: entry.uid,
        displayName: entry.displayName.trim().slice(0, 80) || 'Participante',
        username: sanitizeUsername(entry.username || entry.displayName || 'usuario'),
        group: entry.group,
        photoURL: (entry.photoURL || '').slice(0, 500),
        totalPoints: safePoints,
        totalCorrect: safeCorrect,
        totalAnswered: safeAnswered,
        daysParticipated: safeDays,
        streak: safeStreak,
        lastChallengeDate: '',
        hidden: safeHidden,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminRecalculateLeaderboard(): Promise<number> {
  try {
    const [usersSnap, subsSnap, lbSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'submissions'), limit(500))),
      getDocs(query(collection(db, 'leaderboard'), limit(200))),
    ]);

    const userMap = new Map<string, UserProfile>();
    usersSnap.docs.forEach((d) => {
      const u = d.data() as UserProfile;
      userMap.set(u.uid, u);
    });

    const stats = new Map<
      string,
      {
        totalPoints: number;
        totalCorrect: number;
        totalAnswered: number;
        dates: Set<string>;
        lastDate: string;
      }
    >();

    subsSnap.docs.forEach((d) => {
      const s = d.data() as Submission;
      const entry = stats.get(s.userId) ?? {
        totalPoints: 0,
        totalCorrect: 0,
        totalAnswered: 0,
        dates: new Set<string>(),
        lastDate: '',
      };
      entry.totalPoints = roundPoints(entry.totalPoints + s.score);
      entry.totalCorrect += s.correctCount;
      entry.totalAnswered += s.totalQuestions;
      entry.dates.add(s.submittedDate);
      if (!entry.lastDate || s.submittedDate > entry.lastDate) {
        entry.lastDate = s.submittedDate;
      }
      stats.set(s.userId, entry);
    });

    const batch = writeBatch(db);
    let updated = 0;

    const allIds = new Set<string>([
      ...lbSnap.docs.map((d) => d.id),
      ...userMap.keys(),
    ]);

    allIds.forEach((uid) => {
      const u = userMap.get(uid);
      if (!u) return;
      const st = stats.get(uid);
      batch.set(doc(db, 'leaderboard', uid), {
        uid,
        displayName: u.displayName,
        username: u.username,
        group: u.group,
        photoURL: u.photoURL || '',
        totalPoints: roundPoints(st?.totalPoints ?? 0),
        totalCorrect: st?.totalCorrect ?? 0,
        totalAnswered: st?.totalAnswered ?? 0,
        daysParticipated: st?.dates.size ?? 0,
        streak: st?.dates.size ?? 0,
        lastChallengeDate: st?.lastDate ?? '',
        hidden: u.blocked,
        updatedAt: serverTimestamp(),
      });
      updated++;
    });

    await batch.commit();
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leaderboard');
  }
}

export async function adminResetLeaderboardScores(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'leaderboard'), limit(200)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(doc(db, 'leaderboard', d.id), {
        totalPoints: 0,
        totalCorrect: 0,
        totalAnswered: 0,
        daysParticipated: 0,
        streak: 0,
        lastChallengeDate: '',
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leaderboard');
  }
}

// ---- Question Bank (Admin) ----
export async function fetchAllQuestions(): Promise<Question[]> {
  try {
    const snap = await getDocs(query(collection(db, 'questions'), limit(300)));
    return snap.docs
      .map((d) => d.data() as Question)
      .sort((a, b) => a.theme.localeCompare(b.theme, 'pt-BR'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'questions');
  }
}

export async function saveQuestion(
  data: Omit<Question, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Usuário não autenticado.');
  const id = existingId || toIdSlug('q');
  const path = `questions/${id}`;
  const cleanRelease = (data.releaseAt || '').trim().slice(0, 40);
  const cleanClose = (data.closeAt || '').trim().slice(0, 40);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'questions', id), {
        statement: data.statement.trim().slice(0, 600),
        options: data.options.map((o) => o.trim().slice(0, 220)) as [string, string, string, string],
        correctIndex: data.correctIndex,
        theme: data.theme.trim().slice(0, 60),
        difficulty: data.difficulty,
        points: Math.max(1, Math.min(500, Math.round(data.points))),
        reference: (data.reference || '').trim().slice(0, 120),
        explanation: (data.explanation || '').trim().slice(0, 600),
        releaseAt: cleanRelease,
        closeAt: cleanClose,
        active: Boolean(data.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'questions', id), {
        id,
        statement: data.statement.trim().slice(0, 600),
        options: data.options.map((o) => o.trim().slice(0, 220)) as [string, string, string, string],
        correctIndex: data.correctIndex,
        theme: data.theme.trim().slice(0, 60),
        difficulty: data.difficulty,
        points: Math.max(1, Math.min(500, Math.round(data.points))),
        reference: (data.reference || '').trim().slice(0, 120),
        explanation: (data.explanation || '').trim().slice(0, 600),
        releaseAt: cleanRelease,
        closeAt: cleanClose,
        active: Boolean(data.active),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeQuestion(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'questions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `questions/${id}`);
  }
}

// ---- Daily Challenges ----
export async function fetchChallenges(isAdminView = false): Promise<Challenge[]> {
  try {
    const q = isAdminView
      ? query(collection(db, 'challenges'), limit(100))
      : query(collection(db, 'challenges'), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Challenge)
      .sort((a, b) => new Date(b.releaseAt).getTime() - new Date(a.releaseAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'challenges');
  }
}

export function subscribePublishedChallenges(
  onData: (challenges: Challenge[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'challenges'), where('status', '==', 'published'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Challenge)
        .sort((a, b) => new Date(b.releaseAt).getTime() - new Date(a.releaseAt).getTime());
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Erro ao sincronizar desafios publicados:', err);
    }
  );
}

export async function saveChallenge(
  data: Omit<Challenge, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'questionCount' | 'totalPoints'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Usuário não autenticado.');
  const id = existingId || toIdSlug('ch');
  const path = `challenges/${id}`;
  const boundedQuestions = data.questions.slice(0, 15).map((q) => ({
    id: q.id,
    statement: q.statement.trim().slice(0, 600),
    options: q.options.map((o) => o.trim().slice(0, 220)) as [string, string, string, string],
    correctIndex: q.correctIndex,
    theme: q.theme.trim().slice(0, 60),
    difficulty: q.difficulty,
    points: 1,
    reference: (q.reference || '').trim().slice(0, 120),
    explanation: (q.explanation || '').trim().slice(0, 600),
  }));
  const totalPoints = boundedQuestions.length;

  try {
    if (existingId) {
      await updateDoc(doc(db, 'challenges', id), {
        title: data.title.trim().slice(0, 120),
        description: (data.description || '').trim().slice(0, 400),
        theme: data.theme.trim().slice(0, 60),
        status: data.status,
        releaseAt: data.releaseAt,
        closeAt: data.closeAt,
        showCorrectAnswers: data.showCorrectAnswers,
        showExplanation: Boolean(data.showExplanation),
        questionCount: boundedQuestions.length,
        totalPoints,
        questions: boundedQuestions,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'challenges', id), {
        id,
        title: data.title.trim().slice(0, 120),
        description: (data.description || '').trim().slice(0, 400),
        theme: data.theme.trim().slice(0, 60),
        status: data.status,
        releaseAt: data.releaseAt,
        closeAt: data.closeAt,
        showCorrectAnswers: data.showCorrectAnswers,
        showExplanation: Boolean(data.showExplanation),
        questionCount: boundedQuestions.length,
        totalPoints,
        questions: boundedQuestions,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateChallengeStatus(
  id: string,
  status: Challenge['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'challenges', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `challenges/${id}`);
  }
}

export async function removeChallenge(
  id: string,
  options?: { deleteSubmissionsAndRecalculate?: boolean }
): Promise<{ deletedSubmissions: number }> {
  try {
    const cleanSubs = options?.deleteSubmissionsAndRecalculate ?? false;
    const subDocs = cleanSubs
      ? (
          await getDocs(
            query(collection(db, 'submissions'), where('challengeId', '==', id), limit(400))
          )
        ).docs
      : [];

    const batch = writeBatch(db);
    batch.delete(doc(db, 'challenges', id));
    subDocs.forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();

    if (cleanSubs) {
      await adminRecalculateLeaderboard();
    }
    return { deletedSubmissions: subDocs.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `challenges/${id}`);
  }
}

export async function adminDeleteAllChallengesAndScores(options?: {
  deleteQuestionsBank?: boolean;
}): Promise<{
  deletedChallenges: number;
  deletedSubmissions: number;
  deletedQuestions: number;
  resetLeaderboards: number;
}> {
  const deleteBank = options?.deleteQuestionsBank ?? false;
  try {
    const [chSnap, subSnap, lbSnap, qSnap] = await Promise.all([
      getDocs(query(collection(db, 'challenges'), limit(200))),
      getDocs(query(collection(db, 'submissions'), limit(500))),
      getDocs(query(collection(db, 'leaderboard'), limit(200))),
      deleteBank
        ? getDocs(query(collection(db, 'questions'), limit(300)))
        : Promise.resolve(null),
    ]);

    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const ops: BatchOp[] = [];

    chSnap.docs.forEach((d) => {
      ops.push((b) => b.delete(d.ref));
    });
    subSnap.docs.forEach((d) => {
      ops.push((b) => b.delete(d.ref));
    });
    if (qSnap) {
      qSnap.docs.forEach((d) => {
        ops.push((b) => b.delete(d.ref));
      });
    }
    lbSnap.docs.forEach((d) => {
      ops.push((b) =>
        b.update(d.ref, {
          totalPoints: 0,
          totalCorrect: 0,
          totalAnswered: 0,
          daysParticipated: 0,
          streak: 0,
          lastChallengeDate: '',
          updatedAt: serverTimestamp(),
        })
      );
    });

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      ops.slice(i, i + CHUNK).forEach((fn) => fn(batch));
      await batch.commit();
    }

    return {
      deletedChallenges: chSnap.docs.length,
      deletedSubmissions: subSnap.docs.length,
      deletedQuestions: qSnap ? qSnap.docs.length : 0,
      resetLeaderboards: lbSnap.docs.length,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'challenges');
  }
}

// ---- Submissions ----
export async function fetchUserSubmissions(uid: string): Promise<Submission[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'submissions'), where('userId', '==', uid), limit(200))
    );
    return snap.docs
      .map((d) => d.data() as Submission)
      .sort((a, b) => {
        const ta = (a.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'submissions');
  }
}

export async function fetchAllSubmissions(): Promise<Submission[]> {
  try {
    const snap = await getDocs(query(collection(db, 'submissions'), limit(500)));
    return snap.docs
      .map((d) => d.data() as Submission)
      .sort((a, b) => {
        const ta = (a.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'submissions');
  }
}

export async function submitChallengeAnswers(params: {
  challenge: Challenge;
  profile: UserProfile;
  answers: number[];
  answerTimes?: number[];
  durationSeconds: number;
}): Promise<Submission> {
  const { challenge, profile, answers, answerTimes, durationSeconds } = params;
  const submissionId = `${challenge.id}_${profile.uid}`;
  const path = `submissions/${submissionId}`;

  const safeTimes = challenge.questions.map((_, idx) => {
    const raw = answerTimes?.[idx];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return QUESTION_TIME_SECONDS;
    return Math.round(Math.max(0, Math.min(QUESTION_TIME_SECONDS, raw)) * 10) / 10;
  });

  const questionScores: number[] = [];
  let correctCount = 0;
  let score = 0;
  challenge.questions.forEach((q, idx) => {
    const isCorrect = answers[idx] === q.correctIndex;
    const pts = calculateQuestionScore(isCorrect, safeTimes[idx], QUESTION_TIME_SECONDS);
    questionScores.push(pts);
    if (isCorrect) {
      correctCount++;
      score += pts;
    }
  });
  score = roundPoints(score);

  const nowMs = Date.now();
  const submittedDate = getTodayDateKeyAcre(nowMs);

  try {
    const lbRef = doc(db, 'leaderboard', profile.uid);
    const lbSnap = await getDoc(lbRef);

    const prev = lbSnap.exists()
      ? (lbSnap.data() as LeaderboardEntry)
      : {
          uid: profile.uid,
          displayName: profile.displayName,
          username: profile.username,
          group: profile.group,
          photoURL: profile.photoURL || '',
          totalPoints: 0,
          totalCorrect: 0,
          totalAnswered: 0,
          daysParticipated: 0,
          streak: 0,
          lastChallengeDate: '',
          hidden: false,
        };

    const isNewDay = prev.lastChallengeDate !== submittedDate;
    const yStr = getTodayDateKeyAcre(nowMs - 86400000);
    const nextStreak = isNewDay
      ? prev.lastChallengeDate === yStr
        ? prev.streak + 1
        : Math.max(1, prev.streak)
      : prev.streak;

    const batch = writeBatch(db);
    const subPayload = {
      id: submissionId,
      challengeId: challenge.id,
      challengeTitle: challenge.title.slice(0, 120),
      userId: profile.uid,
      userName: profile.displayName.slice(0, 80),
      userGroup: profile.group,
      answers,
      answerTimes: safeTimes,
      questionScores,
      score,
      correctCount,
      totalQuestions: challenge.questions.length,
      durationSeconds: Math.max(0, Math.min(86400, Math.round(durationSeconds))),
      submittedDate,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'submissions', submissionId), subPayload);

    if (lbSnap.exists()) {
      batch.update(lbRef, {
        displayName: profile.displayName.slice(0, 80),
        username: profile.username.slice(0, 32),
        group: profile.group,
        photoURL: (profile.photoURL || '').slice(0, 500),
        totalPoints: roundPoints(prev.totalPoints + score),
        totalCorrect: prev.totalCorrect + correctCount,
        totalAnswered: prev.totalAnswered + challenge.questions.length,
        daysParticipated: prev.daysParticipated + (isNewDay ? 1 : 0),
        streak: nextStreak,
        lastChallengeDate: submittedDate,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      ...subPayload,
      createdAt: null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---- Announcements ----
export async function fetchAnnouncements(isAdminView = false): Promise<Announcement[]> {
  try {
    const q = isAdminView
      ? query(collection(db, 'announcements'), limit(50))
      : query(collection(db, 'announcements'), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Announcement)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const ta = (a.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as Timestamp | null)?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function saveAnnouncement(
  data: Omit<Announcement, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'updatedAt'>,
  author: { uid: string; displayName: string },
  existingId?: string
): Promise<string> {
  const id = existingId || toIdSlug('av');
  const path = `announcements/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'announcements', id), {
        title: data.title.trim().slice(0, 120),
        body: data.body.trim().slice(0, 1200),
        category: data.category,
        pinned: Boolean(data.pinned),
        published: Boolean(data.published),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'announcements', id), {
        id,
        title: data.title.trim().slice(0, 120),
        body: data.body.trim().slice(0, 1200),
        category: data.category,
        pinned: Boolean(data.pinned),
        published: Boolean(data.published),
        authorName: author.displayName.slice(0, 80),
        authorId: author.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

// ---- Explicit One-Click Admin Seed ----
export async function seedInitialContent(adminUser: UserProfile): Promise<void> {
  const path = 'seed';
  try {
    const batch = writeBatch(db);

    // 1. Default settings
    batch.set(doc(db, 'settings', 'app'), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    // 2. 8 Bible questions
    for (const q of SEED_QUESTIONS) {
      batch.set(doc(db, 'questions', q.id), {
        ...q,
        active: true,
        createdBy: adminUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. 1 published daily challenge (open now for 7 days) + 1 upcoming draft
    const now = new Date();
    const closeActive = new Date(now.getTime() + 7 * 86400000);
    const activeQuestions = SEED_QUESTIONS.slice(0, 5);
    const activePoints = activeQuestions.reduce((a, q) => a + q.points, 0);

    batch.set(doc(db, 'challenges', 'desafio-forjados-01'), {
      id: 'desafio-forjados-01',
      title: 'Desafio 01 – Firmes na Palavra',
      description:
        'Teste seus conhecimentos sobre a armadura de Deus, a mocidade segundo Paulo e a sabedoria dos Salmos e Provérbios.',
      theme: 'Cartas Paulinas',
      status: 'published',
      releaseAt: new Date(now.getTime() - 3600000).toISOString(),
      closeAt: closeActive.toISOString(),
      showCorrectAnswers: 'immediate',
      showExplanation: true,
      questionCount: activeQuestions.length,
      totalPoints: activePoints,
      questions: activeQuestions,
      createdBy: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const draftRelease = new Date(now.getTime() + 2 * 86400000);
    const draftClose = new Date(now.getTime() + 5 * 86400000);
    const draftQuestions = SEED_QUESTIONS.slice(4, 8);
    const draftPoints = draftQuestions.reduce((a, q) => a + q.points, 0);

    batch.set(doc(db, 'challenges', 'desafio-coragem-02'), {
      id: 'desafio-coragem-02',
      title: 'Desafio 02 – Jovens de Coragem',
      description:
        'Daniel, Sadraque, Mesaque, Abede-Nego, Josué e o derramamento do Espírito em Atos.',
      theme: 'Profetas',
      status: 'draft',
      releaseAt: draftRelease.toISOString(),
      closeAt: draftClose.toISOString(),
      showCorrectAnswers: 'after_close',
      showExplanation: true,
      questionCount: draftQuestions.length,
      totalPoints: draftPoints,
      questions: draftQuestions,
      createdBy: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 4. Announcements
    for (const av of SEED_ANNOUNCEMENTS) {
      batch.set(doc(db, 'announcements', av.id), {
        ...av,
        authorName: adminUser.displayName,
        authorId: adminUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
