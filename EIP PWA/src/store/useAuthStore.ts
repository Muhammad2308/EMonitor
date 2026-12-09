import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
    id: number;
    name: string;
    email: string;
    role?: string;
    role_type?: string;
    roles?: string[];
    state_id?: number | null;
    state_name?: string | null;
    lga_id?: number | null;
    lga_name?: string | null;
    status?: string;
    must_change_password?: boolean;
    email_verified?: boolean;
}

interface AuthState {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    setAuth: (user: User, token: string) => void;
    updateUser: (patch: Partial<User>) => void;
    logout: () => void;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set) => ({
            user: null,
            token: null,
            isAuthenticated: false,
            setAuth: (user, token) => {
                localStorage.setItem('auth_token', token);
                const role = user.role || user.role_type;
                set({ user: { ...user, role }, token, isAuthenticated: true });
            },
            updateUser: (patch) =>
                set((state) => ({
                    user: state.user ? { ...state.user, ...patch } : null,
                })),
            logout: () => {
                localStorage.removeItem('auth_token');
                set({ user: null, token: null, isAuthenticated: false });
            },
        }),
        {
            name: 'eip-auth-storage',
        }
    )
);
