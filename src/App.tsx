import { AdminConsole } from './components/AdminConsole';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MyMatchesView } from './components/MyMatchesView';
import { LeaderboardView, ProfileView, ResultsView, SupportView } from './components/PlayerExtras';
import { PlayerHome } from './components/PlayerHome';
import { TournamentsView } from './components/TournamentsView';
import { WalletView } from './components/WalletView';
import { StbProvider, useStb } from './context/StbContext';

function GlobalToast() {
  const { toast } = useStb();
  if (!toast) return null;
  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] pointer-events-none">
      <div
        className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg border ${
          toast.type === 'error'
            ? 'bg-rose-600 text-white border-rose-500'
            : 'bg-emerald-600 text-white border-emerald-500'
        }`}
      >
        {toast.message}
      </div>
    </div>
  );
}

function MainRouter() {
  const { activeView } = useStb();

  switch (activeView) {
    case 'home':
      return <PlayerHome />;
    case 'tournaments':
      return <TournamentsView />;
    case 'my-matches':
      return <MyMatchesView />;
    case 'wallet':
      return <WalletView />;
    case 'results':
      return <ResultsView />;
    case 'leaderboard':
      return <LeaderboardView />;
    case 'support':
      return <SupportView />;
    case 'profile':
      return <ProfileView />;
    case 'admin-overview':
    case 'admin-tournaments':
    case 'admin-payments':
    case 'admin-users':
    case 'admin-settings':
      return <AdminConsole />;
    default:
      return <PlayerHome />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <StbProvider>
        <AuthGate>
          <AppShell>
            <MainRouter />
          </AppShell>
        </AuthGate>
        <GlobalToast />
      </StbProvider>
    </ErrorBoundary>
  );
}
