/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { LandingView } from './components/LandingView';
import { HomeView } from './components/HomeView';
import { ChallengesView } from './components/ChallengesView';
import { RankingView } from './components/RankingView';
import { PerformanceView } from './components/PerformanceView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/admin/AdminView';
import { parseFriendlyError } from './lib/firebase';
import {
  fetchAnnouncements,
  fetchChallenges,
  fetchLeaderboard,
  fetchUserSubmissions,
  subscribePublishedChallenges,
} from './lib/firestoreService';
import type {
  Announcement,
  AppRoute,
  Challenge,
  LeaderboardEntry,
  Submission,
} from './types';

function AppShell() {
  const { firebaseUser, isAdmin, authReady, authError, refreshProfile, signOut } = useAuth();
  const [route, setRoute] = useState<AppRoute>('inicio');
  const [selectedChallenge, setSelectedChallenge] = useState<Challenge | null>(null);

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const uid = firebaseUser?.uid;

  const loadParticipantData = useCallback(async () => {
    if (!uid) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [chRes, subsRes, lbRes, avRes] = await Promise.allSettled([
        fetchChallenges(false),
        fetchUserSubmissions(uid),
        fetchLeaderboard(false),
        fetchAnnouncements(false),
      ]);
      const firstErr =
        (chRes.status === 'rejected' && chRes.reason) ||
        (subsRes.status === 'rejected' && subsRes.reason) ||
        (lbRes.status === 'rejected' && lbRes.reason) ||
        (avRes.status === 'rejected' && avRes.reason) ||
        null;

      if (chRes.status === 'fulfilled') setChallenges(chRes.value);
      if (subsRes.status === 'fulfilled') setSubmissions(subsRes.value);
      if (lbRes.status === 'fulfilled') setLeaderboard(lbRes.value);
      if (avRes.status === 'fulfilled') setAnnouncements(avRes.value);
      if (firstErr) setDataError(parseFriendlyError(firstErr));
    } finally {
      setLoadingData(false);
    }
  }, [uid]);

  useEffect(() => {
    if (!authReady) return;
    if (uid) {
      loadParticipantData();
    } else {
      setChallenges([]);
      setSubmissions([]);
      setLeaderboard([]);
      setAnnouncements([]);
      setSelectedChallenge(null);
      setRoute('inicio');
    }
  }, [authReady, uid, loadParticipantData]);

  // Live sync of published challenges so participants immediately see newly published quizzes
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubscribe = subscribePublishedChallenges(
      (liveChallenges) => {
        setChallenges(liveChallenges);
      },
      (err) => {
        setDataError(parseFriendlyError(err));
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  const handleNavigate = (next: AppRoute) => {
    if (next === 'admin' && !isAdmin) return;
    setSelectedChallenge(null);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChallenge = (challenge: Challenge) => {
    setSelectedChallenge(challenge);
    setRoute('desafios');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-extrabold tracking-tight text-[#0E1726]">
            UMAADELB
          </p>
          <p className="text-xs text-[#5A6577]">Carregando plataforma...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#0E1726] flex flex-col">
      <Navbar route={route} onNavigate={handleNavigate} />

      {authError && firebaseUser && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-sm text-amber-950 flex flex-wrap items-center justify-between gap-3">
            <span>{authError}</span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={refreshProfile}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={signOut}
                className="text-xs font-semibold text-red-800 underline cursor-pointer"
              >
                Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {dataError && firebaseUser && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between gap-3">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={loadParticipantData}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {!firebaseUser ? (
          <LandingView />
        ) : route === 'inicio' ? (
          <HomeView
            challenges={challenges}
            submissions={submissions}
            leaderboard={leaderboard}
            announcements={announcements}
            loading={loadingData}
            onNavigate={handleNavigate}
            onOpenChallenge={handleOpenChallenge}
          />
        ) : route === 'desafios' ? (
          <ChallengesView
            challenges={challenges}
            submissions={submissions}
            selectedChallenge={selectedChallenge}
            onSelectChallenge={setSelectedChallenge}
            onSubmissionComplete={loadParticipantData}
          />
        ) : route === 'ranking' ? (
          <RankingView leaderboard={leaderboard} loading={loadingData} />
        ) : route === 'desempenho' ? (
          <PerformanceView
            challenges={challenges}
            submissions={submissions}
            onReviewChallenge={handleOpenChallenge}
          />
        ) : route === 'perfil' ? (
          <ProfileView />
        ) : route === 'admin' && isAdmin ? (
          <AdminView onPublicDataChanged={loadParticipantData} />
        ) : null}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
