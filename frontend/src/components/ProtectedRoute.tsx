import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { UserRole } from "../data/userMock";
import { useAuth } from "../context/auth-context";

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
}

export const ProtectedRoute = ({ allowedRoles }: ProtectedRouteProps) => {
  const location = useLocation();
  const { loading, user } = useAuth();

  if (loading) {
    return <div className="p-8 text-center text-slate-600">Restaurando sessão...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.hash }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/home" replace />;
  }

  return <Outlet />;
};
