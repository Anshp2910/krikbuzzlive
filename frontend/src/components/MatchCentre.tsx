'use client';

import { KeyboardEvent, useEffect, useState } from 'react';
import { Activity, MessageSquare, Sparkles, Trophy } from 'lucide-react';
import { simulateBall } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { AuthState } from '@/types/match';
import { AskAiTab } from './AskAiTab';
import { AuthModal } from './AuthModal';
import { ChatTab } from './ChatTab';
import { FeedTab } from './FeedTab';
import { PredictTab } from './PredictTab';
import { ScoreboardCard } from './ScoreboardCard';

type TabId = 'feed' | 'predict' | 'chat' | 'ask';

const TABS: Array<{
  id: TabId;
  label: string;
  icon: typeof Activity;
}> = [
  { id: 'feed', label: 'Feed', icon: Activity },
  { id: 'predict', label: 'Predict', icon: Trophy },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
];

const AUTH_STORAGE_KEY = 'krikbuzz:auth';

export function MatchCentre() {
  const matchId = 'demo';
  const {
    status,
    isLoading,
    match,
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    inningsSummaries,
    lastCachedAt,
    appendLocalChatMessage,
  } = useMatchSocket(matchId);

  const [activeTab, setActiveTab] = useState<TabId>('feed');
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        setAuth(JSON.parse(raw) as AuthState);
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  const handleAuthSuccess = (nextAuth: AuthState) => {
    setAuth(nextAuth);
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextAuth));
    } catch {
      // Ignore storage errors
    }
  };

  const handleLogout = () => {
    setAuth(null);
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSimulateBall = async () => {
    if (!auth || auth.user.role !== 'ADMIN' || simulating) return;
    setSimulating(true);
    try {
      await simulateBall(matchId, auth.token);
    } catch {
      // Errors surface via status/connection state
    } finally {
      setSimulating(false);
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = TABS[(index + 1) % TABS.length];
      setActiveTab(next.id);
      document.getElementById(`tab-${next.id}`)?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = TABS[(index - 1 + TABS.length) % TABS.length];
      setActiveTab(prev.id);
      document.getElementById(`tab-${prev.id}`)?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(TABS[0].id);
      document.getElementById(`tab-${TABS[0].id}`)?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = TABS[TABS.length - 1];
      setActiveTab(last.id);
      document.getElementById(`tab-${last.id}`)?.focus();
    }
  };

  return (
    <div className="broadcast-frame min-h-screen text-slate-100">
      <div className="mx-auto max-w-2xl px-3.5 sm:px-5">
        <ScoreboardCard
          status={status}
          isLoading={isLoading}
          match={match}
          scoreboard={scoreboard}
          balls={balls}
          inningsSummaries={inningsSummaries}
          lastCachedAt={lastCachedAt}
          auth={auth}
          onOpenAuth={() => setAuthModalOpen(true)}
          onLogout={handleLogout}
          onSimulateBall={handleSimulateBall}
          simulating={simulating}
        />

        {/* Sharp divider beneath the scoreboard */}
        <div className="mx-auto max-w-2xl h-px bg-gradient-to-r from-transparent via-slate-800/90 to-transparent my-2" />

        <main className="mx-auto max-w-2xl pb-12 pt-4 text-sm">
          {/* Perfect 4-column tab strip */}
          <nav aria-label="Match centre sections" className="mb-4">
            <div
              role="tablist"
              aria-label="Match centre views"
              className="broadcast-card-glow grid grid-cols-4 gap-1 rounded-2xl border border-slate-800/95 bg-slate-900/95 p-1 shadow-2xl shadow-black/30"
            >
              {TABS.map((tab, index) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`group flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/70 ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25 ring-1 ring-emerald-500/30'
                        : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                        isSelected ? 'text-slate-800' : 'group-hover:text-slate-200'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="transition-colors duration-200">{tab.label}</span>
                    {tab.id === 'chat' && chatMessages.length > 0 && (
                      <span
                        className={`media-card assistant relative inline-flex items-center justify-center rounded-full px-1.5 py-0.2 text-[10px] tabular-nums shadow-sm ${
                          isSelected
                            ? 'bg-slate-950/30 text-slate-800'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {chatMessages.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Tab panels — full width, consistent card wrap */}
          <div
            id="panel-feed"
            role="tabpanel"
            aria-labelledby="tab-feed"
            hidden={activeTab !== 'feed'}
          >
            {activeTab === 'feed' && (
              <div className="media-card user relative rounded-2xl border border-slate-800/95 shadow-2xl shadow-black/20">
                <FeedTab balls={balls} isLoading={isLoading} />
              </div>
            )}
          </div>

          <div
            id="panel-predict"
            role="tabpanel"
            aria-labelledby="tab-predict"
            hidden={activeTab !== 'predict'}
          >
            {activeTab === 'predict' && (
              <div className="media-card assistant relative rounded-2xl border border-slate-800/95 shadow-2xl shadow-black/20">
                <PredictTab
                  matchId={matchId}
                  match={match}
                  scoreboard={scoreboard}
                  balls={balls}
                  leaderboard={leaderboard}
                  auth={auth}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              </div>
            )}
          </div>

          <div
            id="panel-chat"
            role="tabpanel"
            aria-labelledby="tab-chat"
            hidden={activeTab !== 'chat'}
          >
            {activeTab === 'chat' && (
              <div className="media-card user relative rounded-2xl border border-slate-800/95 shadow-2xl shadow-black/20">
                <ChatTab
                  matchId={matchId}
                  messages={chatMessages}
                  auth={auth}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onMessageSent={appendLocalChatMessage}
                />
              </div>
            )}
          </div>

          <div
            id="panel-ask"
            role="tabpanel"
            aria-labelledby="tab-ask"
            hidden={activeTab !== 'ask'}
          >
            {activeTab === 'ask' && (
              <div className="media-card assistant relative rounded-2xl border border-slate-800/95 shadow-2xl shadow-black/20">
                <AskAiTab matchId={matchId} />
              </div>
            )}
          </div>
        </main>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
