
import { fetchAuthSession } from "aws-amplify/auth";

const API_URL =
  "https://6oevwkcru4.execute-api.ap-south-1.amazonaws.com/Prod";

async function apiRequest<T>(
  endpoint: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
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
  businessName?: string;
  registrationNumber?: string;
  address?: string;
  serviceArea?: string;
  peopleServed?: string;
  availability?: string;
  vehicleAvailable?: string;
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

export const getCoordinatorVolunteers = () =>
  apiRequest<{ success: boolean; count: number; data: BackendUser[] }>(
    "/coordinator/volunteers",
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

export type Donation = {
  donationId: string;
  donorId: string;
  donorName: string;
  name: string;
  quantity: number;
  remainingQuantity: number;
  location: string;
  category: string;
  preparedAt: string;
  expiryAt: string;
  safetyNotes?: string | null;
  createdAt: string;
  status: "AVAILABLE" | "CANCELLED";
};

export type NgoRequest = {
  requestId: string;
  donationId: string;
  ngoId: string;
  ngoName: string;
  foodName: string;
  location?: string;
  quantity: number;
  beneficiaries?: number;
  message?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  updatedAt: string;
};

export type Assignment = {
  assignmentId: string;
  requestId: string;
  donationId: string;
  ngoId: string;
  volunteerId: string;
  volunteerName: string;
  ngoName: string;
  foodName: string;
  donorId: string;
  donorName: string;
  quantity: number;
  pickupLocation: string;
  deliveryLocation: string;
  status: "ASSIGNED" | "ACCEPTED" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "DELAYED" | "UNSUCCESSFUL";
  createdAt: string;
  updatedAt: string;
};

export type TrackingTimeline = Assignment & {
  timeline: Array<{ eventId: string; status: string; notes?: string; createdAt: string }>;
};

export type NotificationRecord = {
  notificationId: string;
  recipientId: string;
  category: string;
  title: string;
  message: string;
  targetPage?: string;
  read: boolean;
  createdAt: string;
};

const list = <T>(endpoint: string) =>
  apiRequest<{ success: boolean; data: T[] }>(endpoint, "GET").then((result) => result.data);

export const listDonations = () => list<Donation>("/donations");
export const listMyDonations = () => list<Donation>("/donations/mine");
export const createDonation = (body: Partial<Donation>) =>
  apiRequest<{ success: boolean; data: Donation }>("/donations", "POST", body);
export const updateDonation = (donationId: string, body: Partial<Donation>) =>
  apiRequest<{ success: boolean; data: Donation }>(`/donations/${encodeURIComponent(donationId)}`, "PATCH", body);
export const cancelDonation = (donationId: string) =>
  apiRequest<{ success: boolean }>(`/donations/${encodeURIComponent(donationId)}`, "DELETE");

export const createNgoRequest = (body: { donationId: string; quantity: number; beneficiaries?: number; message?: string }) =>
  apiRequest<{ success: boolean; data: NgoRequest }>("/ngo-requests", "POST", body);
export const listNgoRequests = () => list<NgoRequest>("/ngo-requests");
export const listMyNgoRequests = () => list<NgoRequest>("/ngo-requests/mine");
export const decideNgoRequest = (requestId: string, status: "APPROVED" | "REJECTED") =>
  apiRequest<{ success: boolean; data: NgoRequest }>(
    `/ngo-requests/${encodeURIComponent(requestId)}/decision`,
    "POST",
    { status }
  );

export const createAssignment = (requestId: string, volunteerId: string) =>
  apiRequest<{ success: boolean; data: Assignment }>("/assignments", "POST", { requestId, volunteerId });
export const listMyAssignments = () => list<Assignment>("/assignments/mine");
export const listNgoDeliveries = () => list<TrackingTimeline>("/assignments/ngo");
export const listDonorTracking = () => list<TrackingTimeline>("/assignments/donor");
export const updateAssignmentStatus = (assignmentId: string, status: Assignment["status"], notes?: string) =>
  apiRequest<{ success: boolean; data: Assignment }>(
    `/assignments/${encodeURIComponent(assignmentId)}/status`,
    "POST",
    { status, notes }
  );

export const listTracking = () => list<TrackingTimeline>("/tracking");
export const listNotifications = () => list<NotificationRecord>("/notifications");
export const markNotificationRead = (notificationId: string) =>
  apiRequest<{ success: boolean }>(`/notifications/${encodeURIComponent(notificationId)}/read`, "POST");
export const markAllNotificationsRead = () =>
  apiRequest<{ success: boolean }>(`/notifications/read-all`, "POST");
