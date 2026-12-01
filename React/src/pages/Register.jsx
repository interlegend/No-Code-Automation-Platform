import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import logo from "../assets/logo.jpg";

function Register() {
  const { user, authLoading, register, logout } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  if (!authLoading && user && !createdResult) {
    return <Navigate to="/my-automations" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const result = await register(email, password);
      setCreatedResult(result);
    } catch (err) {
      setError(err.message || "Unable to create account");
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueDashboard = () => {
    navigate("/my-automations", { replace: true });
  };

  const handleGoToSignIn = async () => {
    if (createdResult?.sessionActive) {
      await logout();
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-sm p-8 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <img src={logo} alt="NCAP logo" className="h-10 w-10 rounded-lg" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Create Account</h1>
            <p className="text-sm text-gray-500">
              Your workflows remain private to your account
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
              htmlFor="register-email"
              className="text-sm font-semibold text-gray-700"
            >
              Email
            </label>
            <input
              id="register-email"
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
              htmlFor="register-password"
              className="text-sm font-semibold text-gray-700"
            >
              Password (minimum 8 characters)
            </label>
            <input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="register-confirm"
              className="text-sm font-semibold text-gray-700"
            >
              Confirm Password
            </label>
            <input
              id="register-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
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
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div className="text-sm text-gray-600 flex justify-between items-center pt-2 border-t border-gray-100">
          <span>
            Already registered?{" "}
            <Link
              to="/login"
              className="text-indigo-600 font-semibold hover:underline"
            >
              Sign in
            </Link>
          </span>
          <Link to="/" className="text-gray-500 hover:text-gray-800">
            Home
          </Link>
        </div>
      </div>

      {createdResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-created-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-green-100 text-green-700 flex items-center justify-center font-bold text-lg shrink-0">
                ✓
              </div>
              <div>
                <h2
                  id="account-created-title"
                  className="text-lg font-bold text-gray-900"
                >
                  Account created successfully!
                </h2>
                <p className="text-sm text-gray-600 break-all">
                  {createdResult.user?.email}
                </p>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              {createdResult.sessionActive
                ? "Your account has been saved permanently and you are signed in."
                : "Your account has been saved permanently. Please sign in to continue."}
            </p>

            <div className="flex flex-col gap-2 pt-2">
              {createdResult.sessionActive && (
                <button
                  type="button"
                  onClick={handleContinueDashboard}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer transition"
                >
                  Continue to Dashboard
                </button>
              )}
              <button
                type="button"
                onClick={handleGoToSignIn}
                className={`w-full py-2.5 px-4 rounded-xl font-semibold cursor-pointer transition ${
                  createdResult.sessionActive
                    ? "border border-gray-300 text-gray-700 hover:bg-gray-100"
                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                }`}
              >
                Go to Sign In
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Register;
