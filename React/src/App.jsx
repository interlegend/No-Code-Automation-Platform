import "./App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home.jsx";
import My_Automations from "./pages/My_Automations.jsx";
import Templates from "./pages/Templates.jsx";
import Profile from "./pages/Profile.jsx";
import Create_Automation from "./pages/Create_Automation.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { useState } from "react";

function App() {
  const [Search, setSearch] = useState("");
  return (
    <BrowserRouter>
      <AuthProvider>
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route
              path="/templates"
              element={<Templates search={Search} setsearch={setSearch} />}
            />
            <Route
              path="/my-automations"
              element={
                <ProtectedRoute>
                  <My_Automations search={Search} setsearch={setSearch} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/create-automation"
              element={
                <ProtectedRoute>
                  <Create_Automation search={Search} setsearch={setSearch} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminPanel />
                </ProtectedRoute>
              }
            />
          </Routes>
        </ErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
