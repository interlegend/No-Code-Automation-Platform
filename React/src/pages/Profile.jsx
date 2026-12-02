import { useNavigate } from "react-router-dom";
import Nav from "../components/Nav.jsx";
import TelegramSettingsCard from "../components/TelegramSettingsCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";

function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    navigate("/login", { replace: true });
    await logout();
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Nav />
      <div className="w-full max-w-2xl mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 flex flex-col gap-6 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Account Profile</h1>
            <p className="text-sm text-gray-500">
              Signed-in session details for workflow isolation
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-b border-gray-100 py-4 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500 font-medium">Email</span>
              <span className="font-semibold text-gray-900">{user?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 font-medium">User ID</span>
              <span className="font-mono text-gray-700">{user?.id}</span>
            </div>
            {user?.created_at && (
              <div className="flex justify-between">
                <span className="text-gray-500 font-medium">Member Since</span>
                <span className="text-gray-700">{user.created_at}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleLogout}
              className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer transition"
            >
              Sign Out
            </button>
          </div>
        </div>

        <TelegramSettingsCard />
      </div>
    </div>
  );
}

export default Profile;