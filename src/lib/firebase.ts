import { deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const INTERNAL_AUTH_DOMAIN = 'umaadelb.app';

export function usernameToAuthEmail(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  return `${sanitizeUsername(trimmed)}@${INTERNAL_AUTH_DOMAIN}`;
}

export async function getSecondaryAuth(): Promise<Auth> {
  const name = 'admin-user-creator';
  const existing = getApps().find((a) => a.name === name);
  const secondaryApp = existing ? existing : initializeApp(firebaseConfig, name);
  const secondaryAuth = getAuth(secondaryApp);
  await setPersistence(secondaryAuth, inMemoryPersistence);
  return secondaryAuth;
}

export async function disposeSecondaryApp(): Promise<void> {
  const name = 'admin-user-creator';
  const existing = getApps().find((a) => a.name === name);
  if (existing) {
    try {
      await deleteApp(existing);
    } catch {
      // ignore cleanup errors
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique sua configuração do Firebase: cliente offline.');
    }
  }
}

export function parseFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Quota exceeded')) {
    return 'Limite diário do banco de dados atingido. O uso é redefinido à meia-noite (horário do Pacífico).';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Sem permissão para executar esta ação. Verifique se sua conta Google possui e-mail verificado e tente novamente.';
  }
  if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
    return 'Login cancelado antes de concluir. Clique novamente para entrar.';
  }
  if (raw.includes('popup-blocked')) {
    return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
  }
  if (raw.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host
      ? `Este endereço (${host}) ainda não está autorizado para login Google no Firebase. Adicione exatamente "${host}" em Domínios autorizados.`
      : 'Este endereço ainda não está autorizado para login Google no Firebase. Avise o administrador.';
  }
  if (raw.includes('operation-not-allowed')) {
    return 'O login por usuário e senha ainda precisa ser ativado no Firebase (Authentication → Sign-in method → E-mail/senha).';
  }
  if (raw.includes('invalid-credential') || raw.includes('wrong-password') || raw.includes('user-not-found')) {
    return 'Usuário ou senha incorretos. Confira os dados com a liderança e tente novamente.';
  }
  if (raw.includes('email-already-in-use')) {
    return 'Este nome de usuário já está cadastrado. Escolha outro usuário.';
  }
  if (raw.includes('weak-password')) {
    return 'A senha é muito fraca. Use pelo menos 6 caracteres.';
  }
  if (raw.includes('invalid-email')) {
    return 'Nome de usuário inválido. Use apenas letras, números, ponto, traço ou sublinhado.';
  }
  if (raw.includes('too-many-requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (raw.includes('network-request-failed')) {
    return 'Sem conexão com o servidor de login. Verifique sua internet e tente novamente.';
  }
  if (raw.includes('user-disabled')) {
    return 'Esta conta foi desativada no sistema. Fale com a liderança.';
  }
  if (raw.includes('account-exists-with-different-credential')) {
    return 'Já existe uma conta cadastrada com este e-mail usando outro método de acesso.';
  }
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error?.includes('permission-denied') || parsed.error?.includes('insufficient permissions')) {
      return 'Acesso negado pelas regras de segurança. Verifique se sua conta está autenticada com e-mail verificado.';
    }
    return parsed.error || 'Ocorreu um erro ao comunicar com o servidor.';
  } catch {
    return raw || 'Ocorreu um erro inesperado.';
  }
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 28);
  return cleaned.length >= 2 ? cleaned : `jovem${Math.floor(Math.random() * 900 + 100)}`;
}

export function toIdSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const APP_TIMEZONE = 'America/Rio_Branco';
export const APP_TIMEZONE_LABEL = 'Horário do Acre (Rio Branco)';
export const ACRE_UTC_OFFSET = '-05:00'; // Acre uses fixed UTC-05:00 (no DST)

function getAcreParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour') === '24' ? '00' : pick('hour'),
    minute: pick('minute'),
  };
}

export function getTodayDateKeyAcre(nowMs = Date.now()): string {
  const p = getAcreParts(new Date(nowMs));
  return `${p.year}-${p.month}-${p.day}`;
}

export function parseAcreLocalToIso(localValue: string): string {
  if (!localValue) return '';
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/.exec(localValue.trim());
  const normalized = match
    ? `${match[1]}:${match[2] || '00'}${ACRE_UTC_OFFSET}`
    : localValue;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function getAcrePresetLocalValue(
  mode: 'now' | 'today19' | 'tomorrow08' | 'tomorrow19'
): string {
  const nowMs = Date.now();
  const today = getAcreParts(new Date(nowMs));
  if (mode === 'now') {
    return `${today.year}-${today.month}-${today.day}T${today.hour}:${today.minute}`;
  }
  const addDays = (dateStr: string, days: number) => {
    const base = new Date(`${dateStr}T12:00:00${ACRE_UTC_OFFSET}`);
    const next = new Date(base.getTime() + days * 86400000);
    const np = getAcreParts(next);
    return `${np.year}-${np.month}-${np.day}`;
  };
  const todayStr = `${today.year}-${today.month}-${today.day}`;
  if (mode === 'today19') {
    const candidate = `${todayStr}T19:00`;
    const candidateMs = new Date(parseAcreLocalToIso(candidate)).getTime();
    if (candidateMs <= nowMs) {
      return `${addDays(todayStr, 1)}T19:00`;
    }
    return candidate;
  }
  const tomorrowStr = addDays(todayStr, 1);
  return mode === 'tomorrow08' ? `${tomorrowStr}T08:00` : `${tomorrowStr}T19:00`;
}

export function formatDateTimeBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: APP_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDateBR(iso: string): string {
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(iso)
      ? `${iso}T12:00:00${ACRE_UTC_OFFSET}`
      : iso;
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: APP_TIMEZONE,
      day: '2-digit',
      month: 'short',
    }).format(new Date(normalized));
  } catch {
    return iso;
  }
}

export function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = getAcreParts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function formatPoints(value: number | undefined | null): string {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatSeconds(value: number | undefined | null): string {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${n.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}s`;
}

export function formatCountdownBR(targetIso: string, nowMs: number): string {
  const diffMs = Math.max(0, new Date(targetIso).getTime() - nowMs);
  if (diffMs === 0) return 'agora';
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m`;
  if (hours > 0) return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

export function formatLastSeenBR(
  ts: { toMillis?: () => number } | null | undefined,
  nowMs: number
): string {
  const ms = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
  if (!ms) return 'Nunca acessou';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return 'Agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Há ${diffMin} min`;
  const dateKey = getTodayDateKeyAcre(ms);
  const todayKey = getTodayDateKeyAcre(nowMs);
  const yesterdayKey = getTodayDateKeyAcre(nowMs - 86400000);
  const timeStr = new Intl.DateTimeFormat('pt-BR', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(ms));
  if (dateKey === todayKey) return `Hoje às ${timeStr}`;
  if (dateKey === yesterdayKey) return `Ontem às ${timeStr}`;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(ms));
}


