import logo from "../assets/logo.jpg";
import profile from "../assets/profile.jpg";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

function Nav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    navigate("/login", { replace: true });
    await logout();
  };

  return (
    <nav className="flex flex-row h-20 w-full items-center justify-between gap-4 bg-white px-6 border-b border-gray-100">
      <Link to="/" className="flex gap-3 items-center shrink-0">
        <img src={logo} className="h-10 w-10 shrink-0" alt="logo" />
        <div className="font-bold flex items-center text-lg lg:text-xl whitespace-nowrap text-gray-900">
          No Code Automation Platform
        </div>
      </Link>
      <div className="flex justify-center items-center gap-2 lg:gap-4 border rounded-3xl px-3 py-1.5 bg-gray-100 border-gray-200 shrink-0">
        <Link
          to="/"
          className="cursor-pointer px-3 py-1.5 text-sm font-medium hover:text-blue-500 bg-white rounded-2xl whitespace-nowrap"
        >
          Home
        </Link>
        <Link
          to="/my-automations"
          className="cursor-pointer px-3 py-1.5 text-sm font-medium hover:text-blue-500 bg-white rounded-2xl whitespace-nowrap"
        >
          My Automations
        </Link>
        <Link
          to="/templates"
          className="cursor-pointer px-3 py-1.5 text-sm font-medium hover:text-blue-500 bg-white rounded-2xl whitespace-nowrap"
        >
          Templates
        </Link>
        {user && (
          <Link
            to="/admin"
            className="cursor-pointer px-3 py-1.5 text-sm font-medium hover:text-purple-600 bg-white rounded-2xl whitespace-nowrap"
          >
            Admin
          </Link>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {user ? (
          <>
            <span
              title={user.email}
              className="text-sm font-medium text-gray-600 hidden xl:inline max-w-[180px] truncate"
            >
              {user.email}
            </span>
            <Link to="/profile" title="Profile" className="shrink-0">
              <img
                src={profile}
                alt="profile"
                className="h-10 w-10 rounded-full cursor-pointer hover:scale-105 transition"
              />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="py-1.5 px-3 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer transition whitespace-nowrap"
            >
              Logout
            </button>
          </>
        ) : (
          <>
            <Link
              to="/login"
              className="py-2 px-4 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-100 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
            >
              Sign Up
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}

export default Nav;