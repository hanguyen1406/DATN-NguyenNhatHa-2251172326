import {
  AuthResponse,
  GetUserResponse,
  LoginRequest,
  RegisterRequest,
} from "@/types";
import { axios } from "./axios";

export async function getCurrentUser(): Promise<GetUserResponse> {
  const { data } = await axios.get<GetUserResponse>("/api/user");
  return data;
}

export async function login(payload: LoginRequest): Promise<AuthResponse> {
  const { data } = await axios.post<AuthResponse>("/api/auth/login", {
    username: payload.username.trim(),
    password: payload.password,
  });
  return data;
}

export async function register(payload: RegisterRequest): Promise<AuthResponse> {
  const { data } = await axios.post<AuthResponse>("/api/auth/register", {
    username: payload.username.trim(),
    password: payload.password,
    email: payload.email?.trim() || undefined,
    displayName: payload.displayName?.trim() || undefined,
  });
  return data;
}

export async function logout(): Promise<void> {
  await axios.post("/api/auth/logout");
}

export async function forgotPassword(payload: {
  email: string;
  "cf-turnstile-response"?: string;
}): Promise<void> {
  await axios.post("/api/auth/forgot-password", payload);
}

export async function resetPassword(payload: {
  email: string;
  password: string;
  password_confirmation: string;
  token: string;
}): Promise<void> {
  await axios.post("/api/auth/reset-password", payload);
}

export async function resendEmailVerification(payload: {
  "cf-turnstile-response": string;
}): Promise<void> {
  await axios.post("/api/auth/email/verification-notification", payload);
}
