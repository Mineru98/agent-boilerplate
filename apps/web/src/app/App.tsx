import { SessionProvider, useSession } from '@/entities/session';
import { DashboardPage } from '@/pages/dashboard';
import { LoginPage } from '@/pages/login';
import { ToastProvider } from '@/shared/ui';

function AuthGate() {
  const { token, claims } = useSession();
  return token && claims ? <DashboardPage /> : <LoginPage />;
}

export function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <AuthGate />
      </SessionProvider>
    </ToastProvider>
  );
}
