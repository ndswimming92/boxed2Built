import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import PageLoader from '../ui/PageLoader';
import { isUserAuthorized, getAuthorizationError } from '../../utils/authorization';
import { AlertCircle } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading, signOut } = useAuth();
  const denied = !loading && user !== null && !isUserAuthorized(user);

  // Leave the reason up long enough to read, then sign them out, which sends
  // them to the login page.
  useEffect(() => {
    if (!denied) return;
    const timer = setTimeout(() => {
      signOut();
    }, 3000);
    return () => clearTimeout(timer);
    // signOut is recreated on every render of the provider, and that must not
    // restart the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [denied]);

  if (loading) {
    return <PageLoader message="Verifying authentication..." />;
  }

  if (denied) {
    return (
      <div className="min-h-screen bg-linear-to-br from-slate-50 to-slate-100 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-red-100 rounded-full mb-4">
              <AlertCircle className="w-8 h-8 text-red-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h1>
            <p className="text-slate-600 mb-6">{getAuthorizationError(user)}</p>
            <p className="text-sm text-slate-500 mb-4">
              You will be redirected to the login page in a moment...
            </p>
            <a
              href="/admin/login"
              className="inline-block text-emerald-600 hover:text-emerald-700 font-medium"
            >
              Return to Login
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
}
