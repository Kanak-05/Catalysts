
const VALID_ROLES = [
  "DONOR",
  "NGO",
  "VOLUNTEER",
  "COORDINATOR"
];

const VALID_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED"
];

/**
 * Checks whether a user has permission to access
 * a particular role's protected feature.
 *
 * Returns:
 * { allowed: true }
 * or
 * { allowed: false, statusCode, code, message }
 */
export const authorizeRole = (
  user,
  requiredRole
) => {
  if (!user) {
    return {
      allowed: false,
      statusCode: 401,
      code: "UNAUTHENTICATED",
      message: "Authentication is required."
    };
  }

  if (!VALID_ROLES.includes(user.role)) {
    return {
      allowed: false,
      statusCode: 403,
      code: "INVALID_USER_ROLE",
      message: "User role is invalid."
    };
  }

  if (!VALID_STATUSES.includes(user.status)) {
    return {
      allowed: false,
      statusCode: 403,
      code: "INVALID_ACCOUNT_STATUS",
      message: "Account status is invalid."
    };
  }

  if (!VALID_ROLES.includes(requiredRole)) {
    return {
      allowed: false,
      statusCode: 500,
      code: "INVALID_REQUIRED_ROLE",
      message: "Required role configuration is invalid."
    };
  }

  if (user.role !== requiredRole) {
    return {
      allowed: false,
      statusCode: 403,
      code: "ROLE_MISMATCH",
      message: "You do not have permission to access this feature."
    };
  }

  if (user.status === "PENDING") {
    return {
      allowed: false,
      statusCode: 403,
      code: "APPROVAL_PENDING",
      message: "Your account is waiting for Coordinator approval."
    };
  }

  if (user.status === "REJECTED") {
    return {
      allowed: false,
      statusCode: 403,
      code: "ACCOUNT_REJECTED",
      message: "Your account has not been approved."
    };
  }

  return {
    allowed: true
  };
};

/**
 * Checks Coordinator-only access.
 */
export const authorizeCoordinator = (user) => {
  return authorizeRole(user, "COORDINATOR");
};
