
import { fetchAuthSession } from "aws-amplify/auth";

const API_URL =
  "https://6oevwkcru4.execute-api.ap-south-1.amazonaws.com/Prod";

async function apiRequest<T>(
  endpoint: string,
  method: "GET" | "POST",
  body?: unknown
): Promise<T> {
  const session = await fetchAuthSession();

  const token = session.tokens?.idToken?.toString();

  if (!token) {
    throw new Error("Please sign in again.");
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: token,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result?.error?.message || result?.message || "API request failed."
    );
  }

  return result as T;
}

export type BackendUser = {
  userId: string;
  email: string;
  fullName: string;
  role: "DONOR" | "NGO" | "VOLUNTEER" | "COORDINATOR";
  status: "PENDING" | "APPROVED" | "REJECTED";
  phone?: string;
  rejectionReason?: string;
};

export const getMyProfile = () =>
  apiRequest<{ success: boolean; data: BackendUser }>("/users/me", "GET");

export const createMyProfile = (profile: {
  role: "DONOR" | "NGO" | "VOLUNTEER";
  fullName: string;
  phone?: string;
}) =>
  apiRequest<{ success: boolean; data: BackendUser }>(
    "/users/profile",
    "POST",
    profile
  );

export const getPendingUsers = () =>
  apiRequest<{ success: boolean; count: number; data: BackendUser[] }>(
    "/coordinator/pending-users",
    "GET"
  );

export const approveUser = (userId: string) =>
  apiRequest<{ success: boolean; data: BackendUser }>(
    `/coordinator/users/${encodeURIComponent(userId)}/approve`,
    "POST"
  );

export const rejectUser = (userId: string, reason: string) =>
  apiRequest<{ success: boolean; data: BackendUser }>(
    `/coordinator/users/${encodeURIComponent(userId)}/reject`,
    "POST",
    { reason }
  );
