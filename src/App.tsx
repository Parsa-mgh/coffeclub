import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { RequireRole } from "./components/RequireRole";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import CustomerDashboard from "./pages/CustomerDashboard";
import OperatorDashboard from "./pages/OperatorDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import ManagerDashboard from "./pages/ManagerDashboard";
import RoleRedirect from "./pages/RoleRedirect";
import AuthDiagnosticsPage from "./pages/AuthDiagnosticsPage";

export default function App() {
  return <AuthProvider><BrowserRouter><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/diagnostics" element={<AuthDiagnosticsPage />} />
    <Route path="/customer" element={<RequireRole role="customer"><CustomerDashboard /></RequireRole>} />
    <Route path="/operator" element={<RequireRole role="operator"><OperatorDashboard /></RequireRole>} />
    <Route path="/admin" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>} />
    <Route path="/manager" element={<RequireRole role="manager"><ManagerDashboard /></RequireRole>} />
    <Route path="/dashboard" element={<RoleRedirect />} />
    <Route path="/register" element={<Navigate to="/" replace />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></BrowserRouter></AuthProvider>;
}
