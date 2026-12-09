import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getAuthToken, setAuthToken, subscribeNetworkRecovery } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState(null);

  const refreshProfile = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me', { timeoutMs: 25000 });
      setUser(data.user);
    } catch (err) {
      if (err?.status === 401) {
        setAuthToken('');
        setUser(null);
      } else {
        setUser((prev) => prev);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await apiRequest('/health');
      setHealth(h);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
    refreshHealth();
    const onUnauthorized = () => setUser(null);
    window.addEventListener('workshopnotes:unauthorized', onUnauthorized);
    const unsubRecovery = subscribeNetworkRecovery({
      onRecover: () => {
        if (getAuthToken()) {
          void refreshProfile();
        }
        void refreshHealth();
      },
    });
    return () => {
      window.removeEventListener('workshopnotes:unauthorized', onUnauthorized);
      unsubRecovery();
    };
  }, [refreshProfile, refreshHealth]);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.access_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (email, fullName, password, knowledgeLevel = 'intermediate') => {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        full_name: fullName,
        password,
        knowledge_level: knowledgeLevel,
      }),
    });
    setAuthToken(data.access_token);
    setUser(data.user);
    return data.user;
  };

  const updateProfile = async (updates) => {
    const data = await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    setAuthToken('');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        health,
        login,
        register,
        logout,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
