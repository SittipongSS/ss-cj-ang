import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [role, setRole] = useState(null); // 'admin' | 'editor' | 'viewer'
  const [currentEmployee, setCurrentEmployee] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const fetchUserRole = async (userId) => {
    const { data } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();
    if (data) setRole(data.role);
    else setRole('viewer'); // default role
  };

  const fetchEmployeeData = async (email) => {
    if (!email) return;
    const { data } = await supabase
      .from('employees')
      .select('*')
      .eq('email', email)
      .single();
    if (data) setCurrentEmployee(data);
    else setCurrentEmployee(null);
  };

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (import.meta.env.DEV && !session) {
        const mockUser = {
          id: 'mock-user-id',
          email: 'dev@scentandsense.co.th',
          user_metadata: { name: 'Developer' }
        };
        setUser(mockUser);
        setRole('admin');
        setAuthLoading(false);
        return;
      }
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserRole(session.user.id);
        fetchEmployeeData(session.user.email);
      }
      setAuthLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (import.meta.env.DEV && !session) {
        return;
      }
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserRole(session.user.id);
        fetchEmployeeData(session.user.email);
      } else {
        setRole(null);
        setCurrentEmployee(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loginWithEmail = async (email, password) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      return false;
    }
    return true;
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    if (error) setAuthError(error.message);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setCurrentEmployee(null);
  };

  const isAdmin = role === 'admin';
  const isEditor = role === 'admin' || role === 'editor';
  const isViewer = true; // everyone logged in can view

  return (
    <AuthContext.Provider value={{
      user, session, role, currentEmployee, authLoading, authError,
      loginWithEmail, loginWithGoogle, logout,
      isAdmin, isEditor, isViewer
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
