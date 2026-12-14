import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getAccessToken,
  getRefreshToken,
  SESSION_EXPIRED_EVENT,
} from "../api/client.js";
import {
  getProfile,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
  updateProfile as updateProfileRequest,
} from "../api/auth.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let isCurrent = true;

    function handleSessionExpired() {
      setUser(null);
      setIsLoading(false);
    }

    async function loadProfile() {
      if (!getAccessToken() && !getRefreshToken()) {
        setIsLoading(false);
        return;
      }

      try {
        const profile = await getProfile();
        if (isCurrent) {
          setUser(profile);
        }
      } catch (error) {
        if (isCurrent) {
          setUser(null);
          if (getAccessToken() || getRefreshToken()) {
            setAuthError(error);
          }
        }
      } finally {
        if (isCurrent) {
          setIsLoading(false);
        }
      }
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    loadProfile();

    return () => {
      isCurrent = false;
      window.removeEventListener(
        SESSION_EXPIRED_EVENT,
        handleSessionExpired,
      );
    };
  }, []);

  async function login(credentials) {
    setAuthError(null);
    await loginRequest(credentials);
    const profile = await getProfile();
    setUser(profile);
    return profile;
  }

  async function register(userData) {
    setAuthError(null);
    return registerRequest(userData);
  }

  async function updateProfile(profileData) {
    setAuthError(null);
    const profile = await updateProfileRequest(profileData);
    setUser(profile);
    return profile;
  }

  const refreshProfile = useCallback(async () => {
    setAuthError(null);
    const profile = await getProfile();
    setUser(profile);
    return profile;
  }, []);

  async function logout() {
    setAuthError(null);
    try {
      await logoutRequest();
    } finally {
      setUser(null);
    }
  }

  const contextValue = useMemo(
    () => ({
      user,
      isLoading,
      authError,
      login,
      logout,
      register,
      updateProfile,
      refreshProfile,
    }),
    [user, isLoading, authError, refreshProfile],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth должен использоваться внутри AuthProvider.");
  }
  return context;
}
