import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, allowedRole }) {
  const { currentUser, profile } = useAuth();

  if (!currentUser) return <Navigate to="/login" />;
  if (allowedRole && profile?.role !== allowedRole) return <Navigate to="/login" />;

  return children;
}
