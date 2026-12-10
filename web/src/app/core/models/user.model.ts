export type UserRole = 'super_admin' | 'agency_owner';

export const ALLOWED_ROLES: readonly UserRole[] = ['super_admin', 'agency_owner'];

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  role: UserRole;
  agency_id?: number | null;
  agency?: any;
  is_active?: boolean;
  profile_completed?: boolean;
  designation?: string;
  cnic_passport?: string;
  email_verified_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  user: User;
  token: string;
  token_type: string;
  expires_in?: number;
}
