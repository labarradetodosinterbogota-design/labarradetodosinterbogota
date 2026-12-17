import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { Spinner } from './components/atoms';
import { UserStatus } from './types';
import { PublicLayout, PrivateLayout } from './components/templates';
import { lazyPage } from './utils/lazyPage';

/** Home stays eager for faster first paint / LCP on the landing route. */
import { Home } from './pages/public/Home';

const ChantsLibrary = lazyPage(() => import('./pages/public/ChantsLibrary'), 'ChantsLibrary');
const Calendar = lazyPage<{ variant?: 'public' | 'private' }>(
  () => import('./pages/public/Calendar'),
  'Calendar'
);
const History = lazyPage(() => import('./pages/public/History'), 'History');
const Donations = lazyPage(() => import('./pages/public/Donations'), 'Donations');
const Raffles = lazyPage(() => import('./pages/public/Raffles'), 'Raffles');
const RaffleDetail = lazyPage(() => import('./pages/public/RaffleDetail'), 'RaffleDetail');
const Login = lazyPage(() => import('./pages/auth/Login'), 'Login');
const Register = lazyPage(() => import('./pages/auth/Register'), 'Register');
const PendingApproval = lazyPage(() => import('./pages/auth/PendingApproval'), 'PendingApproval');
const Dashboard = lazyPage(() => import('./pages/private/Dashboard'), 'Dashboard');
const Members = lazyPage(() => import('./pages/private/Members'), 'Members');
const Voting = lazyPage(() => import('./pages/private/Voting'), 'Voting');
const Documents = lazyPage(() => import('./pages/private/Documents'), 'Documents');
const Forum = lazyPage(() => import('./pages/private/Forum'), 'Forum');
const LiveChat = lazyPage(() => import('./pages/private/LiveChat'), 'LiveChat');
const MembershipCard = lazyPage(() => import('./pages/private/MembershipCard'), 'MembershipCard');
const Contribute = lazyPage(() => import('./pages/private/Contribute'), 'Contribute');
const AdminDashboard = lazyPage(() => import('./pages/admin/AdminDashboard'), 'AdminDashboard');
const AdminChants = lazyPage(() => import('./pages/admin/AdminChants'), 'AdminChants');
const AdminVoting = lazyPage(() => import('./pages/admin/AdminVoting'), 'AdminVoting');
const AdminDocuments = lazyPage(() => import('./pages/admin/AdminDocuments'), 'AdminDocuments');
const AdminInventory = lazyPage(() => import('./pages/admin/AdminInventory'), 'AdminInventory');
const AdminCalendar = lazyPage(() => import('./pages/admin/AdminCalendar'), 'AdminCalendar');
const AdminFinanceInitiatives = lazyPage(
  () => import('./pages/admin/AdminFinanceInitiatives'),
  'AdminFinanceInitiatives'
);
const AdminRaffles = lazyPage(() => import('./pages/admin/AdminRaffles'), 'AdminRaffles');

const INACTIVE_ACCESS_MESSAGE =
  'Tu cuenta no tiene acceso al área privada. Si tu solicitud fue rechazada, contacta a un coordinador.';

const RouteFallback: React.FC = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
    <Spinner size="lg" />
  </div>
);

const SessionGuardRedirect: React.FC<{ message: string }> = ({ message }) => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    void (async () => {
      try {
        await signOut();
      } finally {
        navigate('/login', { replace: true, state: { membershipMessage: message } });
      }
    })();
  }, [signOut, navigate, message]);

  return (
    <div className="flex justify-center items-center min-h-screen">
      <Spinner size="lg" />
    </div>
  );
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.status !== UserStatus.ACTIVE) {
    if (user.status === UserStatus.PENDING) {
      return <Navigate to="/cuenta-pendiente" replace />;
    }
    return <SessionGuardRedirect message={INACTIVE_ACCESS_MESSAGE} />;
  }

  return <>{children}</>;
};

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  if (user?.role !== 'coordinator_admin' || user?.status !== UserStatus.ACTIVE) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

const CalendarAccessRoute: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  if (user?.status === UserStatus.ACTIVE) {
    return (
      <PrivateLayout>
        <Calendar variant="private" />
      </PrivateLayout>
    );
  }

  return (
    <PublicLayout>
      <Calendar variant="public" />
    </PublicLayout>
  );
};

export const Router: React.FC = () => {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/"
            element={
              <PublicLayout>
                <Home />
              </PublicLayout>
            }
          />
          <Route
            path="/chants"
            element={
              <PublicLayout>
                <ChantsLibrary />
              </PublicLayout>
            }
          />
          <Route path="/calendar" element={<CalendarAccessRoute />} />
          <Route
            path="/history"
            element={
              <PublicLayout>
                <History />
              </PublicLayout>
            }
          />
          <Route
            path="/donaciones"
            element={
              <PublicLayout>
                <Donations />
              </PublicLayout>
            }
          />
          <Route
            path="/sorteos"
            element={
              <PublicLayout>
                <Raffles />
              </PublicLayout>
            }
          />
          <Route
            path="/sorteos/:raffleId"
            element={
              <PublicLayout>
                <RaffleDetail />
              </PublicLayout>
            }
          />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/cuenta-pendiente" element={<PendingApproval />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Dashboard />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/members"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Members />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/voting"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Voting />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route path="/events" element={<Navigate to="/calendar" replace />} />
          <Route
            path="/documents"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Documents />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/forum"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Forum />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/chat"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <LiveChat />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/membership-card"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <MembershipCard />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/contribute"
            element={
              <ProtectedRoute>
                <PrivateLayout>
                  <Contribute />
                </PrivateLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminDashboard />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/chants"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminChants />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/voting"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminVoting />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/documents"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminDocuments />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/inventory"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminInventory />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/calendar"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminCalendar />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/iniciativas"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminFinanceInitiatives />
                </PrivateLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/sorteos"
            element={
              <AdminRoute>
                <PrivateLayout>
                  <AdminRaffles />
                </PrivateLayout>
              </AdminRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};
