import type { AccountCredentials, AccountInfo } from "@/shared/api/generated";
import { http } from "@/shared/api/http";

export const requestRegister = http.post<AccountCredentials, AccountInfo>("/auth/register");
export const requestLogin = http.post<AccountCredentials, AccountInfo>("/auth/login");
export const requestCurrent = http.post<Record<string, never>, AccountInfo>("/auth/me");
export const requestLogout = http.post<Record<string, never>, null>("/auth/logout");
