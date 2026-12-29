import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem("healthconnect_token");
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      const token = localStorage.getItem("healthconnect_token");

      if (!token) {
        if (active) setLoading(false);
        return;
      }

      try {
        // Assumes GET /api/auth/me returns { user: {...} }.
        const response = await api.get("/auth/me");
        if (active) setUser(response.data.user);
      } catch {
        if (active) {
          localStorage.removeItem("healthconnect_token");
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadUser();

    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const token = response.data.token;

    if (!token) {
      throw new Error("The server did not return an authentication token.");
    }

    localStorage.setItem("healthconnect_token", token);

    let loggedInUser = response.data.user;
    if (loggedInUser) {
      setUser(loggedInUser);
    } else {
      const me = await api.get("/auth/me");
      loggedInUser = me.data.user;
      setUser(loggedInUser);
    }
    return {
      ...loggedInUser,
      requiresHospitalSelection: Boolean(response.data.requiresHospitalSelection),
    };
  };

  const selectActiveHospital = async (hospitalId) => {
    const response = await api.patch("/doctors/active-hospital", { hospitalId });
    if (response.data?.token) {
      localStorage.setItem("healthconnect_token", response.data.token);
    }
    setUser((prev) =>
      prev
        ? {
            ...prev,
            activeHospital: response.data.activeHospital || prev.activeHospital,
            affiliations: response.data.affiliations || prev.affiliations,
          }
        : prev
    );
    return response.data;
  };

  const register = async (name, email, password, role) => {
    const response = await api.post("/auth/register", {
      name,
      email,
      password,
      role,
    });

    let loggedInUser = null;
    if (response.data.token) {
      localStorage.setItem("healthconnect_token", response.data.token);

      if (response.data.user) {
        loggedInUser = response.data.user;
        setUser(loggedInUser);
      } else {
        const me = await api.get("/auth/me");
        loggedInUser = me.data.user;
        setUser(loggedInUser);
      }
    }

    return { ...response.data, user: loggedInUser };
  };

  const updateUserProfile = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, selectActiveHospital, updateUserProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}