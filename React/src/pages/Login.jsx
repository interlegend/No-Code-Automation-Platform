import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import logo from "../assets/logo.jpg";

function Login() {
  const { user, authLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state?.from?.pathname || "/my-automations") +
    (location.state?.from?.search || "");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-sm p-8 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <img src={logo} alt="NCAP logo" className="h-10 w-10 rounded-lg" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Sign In</h1>
            <p className="text-sm text-gray-500">
              Access your personal automation workflows
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="login-email"
              className="text-sm font-semibold text-gray-700"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="login-password"
              className="text-sm font-semibold text-gray-700"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`mt-2 py-2.5 px-4 rounded-xl text-white font-semibold transition ${
              submitting
                ? "bg-indigo-400 cursor-not-allowed"
                : "bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
            }`}
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setEmail("test@ncap.app");
              setPassword("Password123!");
              setError("");
              setSubmitting(true);
              try {
                await login("test@ncap.app", "Password123!");
                navigate(redirectTo, { replace: true });
              } catch (err) {
                setError(err.message || "Unable to sign in");
              } finally {
                setSubmitting(false);
              }
            }}
            className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer transition flex items-center justify-center gap-2"
          >
            ⚡ Quick Test Login (test@ncap.app)
          </button>
        </form>


        <div className="text-sm text-gray-600 flex justify-between items-center pt-2 border-t border-gray-100">
          <span>
            New here?{" "}
            <Link
              to="/register"
              className="text-indigo-600 font-semibold hover:underline"
            >
              Create an account
            </Link>
          </span>
          <Link to="/" className="text-gray-500 hover:text-gray-800">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
