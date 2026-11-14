import type { components } from "@/shared/api/schema";
import { http } from "@/shared/api/http";

type Schemas = components["schemas"];
export type Account = Schemas["AccountInfo"];
type Credentials = Schemas["AccountCredentials"];
export const requestRegister = http.post<Credentials, Account>("/auth/register");
export const requestLogin = http.post<Credentials, Account>("/auth/login");
export const requestCurrent = http.post<Record<string, never>, Account>("/auth/me");
export const requestLogout = http.post<Record<string, never>, null>("/auth/logout");
