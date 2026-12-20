
export type UserRole =
  | "DONOR"
  | "NGO"
  | "VOLUNTEER"
  | "COORDINATOR";

export type ApprovalStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export type DonationStatus =
  | "AVAILABLE"
  | "PARTIALLY_RESERVED"
  | "FULLY_RESERVED"
  | "PICKUP_SCHEDULED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "EXPIRED"
  | "CANCELLED";

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: ApprovalStatus;
  phone?: string;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
}

export interface Donation {
  donationId: string;
  donorId: string;
  foodName: string;
  description?: string;
  category: string;
  totalQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  quantityUnit: string;
  preparedAt?: string;
  expiresAt: string;
  pickupLocation?: string;
  storageConditions?: string;
  foodSafetyInfo?: string;
  photoKeys?: string[];
  status: DonationStatus;
  createdAt: string;
  updatedAt?: string;
}
