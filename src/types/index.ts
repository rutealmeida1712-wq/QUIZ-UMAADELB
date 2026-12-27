import type { Timestamp } from 'firebase/firestore';

export type UserGroup = 'Jovens' | 'Adolescentes' | 'Liderança';
export type UserRole = 'participant' | 'admin';
export type DifficultyLevel = 'Fácil' | 'Médio' | 'Difícil';
export type ChallengeStatus = 'draft' | 'published' | 'blocked';
export type ShowAnswersPolicy = 'immediate' | 'after_close' | 'never';
export type AnnouncementCategory = 'Culto' | 'Desafio' | 'Evento' | 'Geral';

export const BIBLE_THEMES = [
  'Antigo Testamento',
  'Novo Testamento',
  'Evangelhos',
  'Cartas Paulinas',
  'Salmos e Provérbios',
  'Profetas',
  'Atos e Igreja Primitiva',
  'Doutrina Bíblica',
] as const;

export const BOOTSTRAP_ADMIN_EMAILS = [
  'rutealmeida1712@gmail.com',
  'juliocesar19970208@gmail.com',
] as const;

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return BOOTSTRAP_ADMIN_EMAILS.includes(email.toLowerCase() as (typeof BOOTSTRAP_ADMIN_EMAILS)[number]);
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  group: UserGroup;
  bio?: string;
  photoURL?: string;
  role: UserRole;
  blocked: boolean;
  isOnline?: boolean;
  lastSeenAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const ONLINE_THRESHOLD_MS = 3 * 60 * 1000;

export function isUserCurrentlyOnline(
  user: Pick<UserProfile, 'isOnline' | 'lastSeenAt'>,
  nowMs: number
): boolean {
  if (!user.isOnline || !user.lastSeenAt) return false;
  const tsMs = typeof user.lastSeenAt.toMillis === 'function' ? user.lastSeenAt.toMillis() : 0;
  if (!tsMs) return false;
  return nowMs - tsMs <= ONLINE_THRESHOLD_MS;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  username: string;
  group: UserGroup;
  photoURL?: string;
  totalPoints: number;
  totalCorrect: number;
  totalAnswered: number;
  daysParticipated: number;
  streak: number;
  lastChallengeDate?: string;
  hidden: boolean;
  updatedAt?: Timestamp | null;
}

export interface Question {
  id: string;
  statement: string;
  options: [string, string, string, string];
  correctIndex: number;
  theme: string;
  difficulty: DifficultyLevel;
  points: number;
  reference?: string;
  explanation?: string;
  releaseAt?: string;
  closeAt?: string;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChallengeQuestionSnapshot {
  id: string;
  statement: string;
  options: [string, string, string, string];
  correctIndex: number;
  theme: string;
  difficulty: DifficultyLevel;
  points: number;
  reference?: string;
  explanation?: string;
}

export interface Challenge {
  id: string;
  title: string;
  description?: string;
  theme: string;
  status: ChallengeStatus;
  releaseAt: string; // ISO string
  closeAt: string; // ISO string
  showCorrectAnswers: ShowAnswersPolicy;
  showExplanation: boolean;
  questionCount: number;
  totalPoints: number;
  questions: ChallengeQuestionSnapshot[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const QUESTION_TIME_SECONDS = 25;
export const DAILY_QUESTION_COUNT = 10;
export const DAILY_WINDOW_HOURS = 24;
export const DAILY_WINDOW_MS = DAILY_WINDOW_HOURS * 60 * 60 * 1000;

export function calculateQuestionScore(
  isCorrect: boolean,
  secondsTaken: number,
  maxSeconds = QUESTION_TIME_SECONDS
): number {
  if (!isCorrect) return 0;
  const clamped = Math.max(0, Math.min(maxSeconds, secondsTaken));
  // 1.00 pt for instant answer, smoothly decreasing to 0.50 pt at maxSeconds (25s)
  const raw = 0.5 + 0.5 * (1 - clamped / maxSeconds);
  return Math.round(raw * 100) / 100;
}

export function roundPoints(val: number): number {
  return Math.round(val * 100) / 100;
}

export interface Submission {
  id: string;
  challengeId: string;
  challengeTitle: string;
  userId: string;
  userName: string;
  userGroup: UserGroup;
  answers: number[];
  answerTimes?: number[];
  questionScores?: number[];
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  submittedDate: string; // YYYY-MM-DD
  createdAt?: Timestamp | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  published: boolean;
  authorName: string;
  authorId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AppSettings {
  orgName: string;
  orgSubtitle?: string;
  slogan: string;
  verseText?: string;
  verseRef?: string;
  easyPoints: number;
  mediumPoints: number;
  hardPoints: number;
  defaultShowAnswers: ShowAnswersPolicy;
  registrationOpen: boolean;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'updatedAt'> = {
  orgName: 'UMAADELB',
  orgSubtitle: "União de Mocidade e Adolescentes da Assembleia de Deus El' Betel",
  slogan: 'JOVENS – FORJADOS EM CRISTO',
  verseText:
    'Ninguém despreze a tua mocidade; mas sê o exemplo dos fiéis, na palavra, no trato, no amor, no espírito, na fé, na pureza.',
  verseRef: '1 Timóteo 4:12',
  easyPoints: 1,
  mediumPoints: 1,
  hardPoints: 1,
  defaultShowAnswers: 'immediate',
  registrationOpen: true,
};

export type AppRoute = 'inicio' | 'desafios' | 'ranking' | 'desempenho' | 'perfil' | 'admin';

export const ASSETS = {
  heroBanner: '/assets/aistudio/Captura_de_tela_2026-12-25_224753_1639e720.png',
  emblem: '/src/assets/images/umaadelb_emblem_1798248135562.jpg',
  dailyBanner: '/src/assets/images/banner_daily_challenge_1798248134977.jpg',
  rankingBanner: '/src/assets/images/banner_ranking_podium_1798248135576.jpg',
} as const;
