import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

import {
  authorizeCoordinator
} from "./shared/authorization.mjs";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.USERS_TABLE;
const ROLE_STATUS_INDEX = "RoleStatusIndex";

const allowedRoles = ["DONOR", "NGO", "VOLUNTEER"];
const allRoles = [...allowedRoles, "COORDINATOR"];


const response = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
  },
  body: JSON.stringify(data)
});


const errorResponse = (statusCode, code, message) =>
  response(statusCode, {
    success: false,
    error: { code, message }
  });

export const createHandler = (database, tableName) => {
  return async (event) => {
    let operation = "GENERAL";

    try {
      const method = event.httpMethod;
      const path = event.resource || event.path;

      const claims =
        event.requestContext?.authorizer?.claims;

      if (
        typeof claims?.sub !== "string" ||
        !claims.sub.trim() ||
        typeof claims?.email !== "string" ||
        !claims.email.trim()
      ) {
        return errorResponse(
          401,
          "UNAUTHORIZED",
          "Valid Cognito authentication is required."
        );
      }

      const emailVerified =
        claims.email_verified === "true" ||
        claims.email_verified === true;

      if (!emailVerified) {
        return errorResponse(
          403,
          "EMAIL_NOT_VERIFIED",
          "Please verify your email before continuing."
        );
      }

      const userId = claims.sub;
      const email = claims.email;

      // GET /users/me
      // Pending and rejected users can check their own status.
      if (method === "GET" && path === "/users/me") {
        const result = await database.send(
          new GetCommand({
            TableName: tableName,
            Key: { userId }
          })
        );

        if (!result.Item) {
          return errorResponse(
            404,
            "PROFILE_NOT_FOUND",
            "User profile does not exist."
          );
        }

        const requestedRole =
          event.queryStringParameters?.role;

        if (requestedRole !== undefined) {
          if (!allRoles.includes(requestedRole)) {
            return errorResponse(
              400,
              "INVALID_ROLE",
              "The selected role is invalid."
            );
          }

          if (result.Item.role !== requestedRole) {
            return errorResponse(
              403,
              "ROLE_MISMATCH",
              "This account is not registered for the selected role."
            );
          }
        }

        return response(200, {
          success: true,
          data: result.Item
        });
      }

      // POST /users/profile
      if (method === "POST" && path === "/users/profile") {
        operation = "CREATE_PROFILE";

        let body;

        try {
          body = JSON.parse(event.body || "{}");
        } catch {
          return errorResponse(
            400,
            "INVALID_JSON",
            "Request body must contain valid JSON."
          );
        }

        const role = body.role;

        const fullName =
          typeof body.fullName === "string"
            ? body.fullName.trim()
            : "";

        if (!allowedRoles.includes(role)) {
          return errorResponse(
            400,
            "INVALID_ROLE",
            "Select DONOR, NGO or VOLUNTEER."
          );
        }

        if (!fullName || fullName.length > 100) {
          return errorResponse(
            400,
            "INVALID_NAME",
            "Full name is required and must be at most 100 characters."
          );
        }

        const phone =
          typeof body.phone === "string"
            ? body.phone.trim()
            : undefined;

        if (phone && phone.length > 25) {
          return errorResponse(
            400,
            "INVALID_PHONE",
            "Phone number is too long."
          );
        }

        const optionalFields = [
          "businessName",
          "registrationNumber",
          "address",
          "serviceArea",
          "peopleServed",
          "availability",
          "vehicleAvailable"
        ];

        const additionalProfileFields = {};

        for (const field of optionalFields) {
          const fieldValue = body[field];

          if (fieldValue !== undefined && fieldValue !== null) {
            if (typeof fieldValue !== "string") {
              return errorResponse(
                400,
                "INVALID_PROFILE_FIELD",
                `${field} must be a string.`
              );
            }

            const value = fieldValue.trim();

            if (value.length > 500) {
              return errorResponse(
                400,
                "INVALID_PROFILE_FIELD",
                `${field} must be at most 500 characters.`
              );
            }

            if (value) {
              additionalProfileFields[field] = value;
            }
          }
        }

        const now = new Date().toISOString();

        const status =
          role === "DONOR" ? "APPROVED" : "PENDING";

        const profile = {
          userId,
          email,
          fullName,
          role,
          status,
          roleStatus: `${role}#${status}`,
          ...(phone ? { phone } : {}),
          ...additionalProfileFields,
          createdAt: now
        };

        await database.send(
          new PutCommand({
            TableName: tableName,
            Item: profile,
            ConditionExpression: "attribute_not_exists(userId)"
          })
        );

        return response(201, {
          success: true,
          message: "User profile created successfully.",
          data: profile
        });
      }

      // ------------------------------------------------
      // COORDINATOR AUTHORIZATION
      // ------------------------------------------------

      const coordinatorRoutes = [
        "/coordinator/pending-users",
        "/coordinator/users/{userId}/approve",
        "/coordinator/users/{userId}/reject"
      ];

      if (
        coordinatorRoutes.includes(path)
      ) {
        const coordinatorResult = await database.send(
          new GetCommand({
            TableName: tableName,
            Key: { userId }
          })
        );

        const coordinator = coordinatorResult.Item;

        const authorization =
          authorizeCoordinator(coordinator);

        if (!authorization.allowed) {
          return errorResponse(
            authorization.statusCode,
            authorization.code || "FORBIDDEN",
            authorization.message
          );
        }

        // GET /coordinator/pending-users
        if (
          method === "GET" &&
          path === "/coordinator/pending-users"
        ) {
          const [ngoResult, volunteerResult] =
            await Promise.all([
              database.send(
                new QueryCommand({
                  TableName: tableName,
                  IndexName: ROLE_STATUS_INDEX,
                  KeyConditionExpression: "roleStatus = :roleStatus",
                  ExpressionAttributeValues: {
                    ":roleStatus": "NGO#PENDING"
                  }
                })
              ),

              database.send(
                new QueryCommand({
                  TableName: tableName,
                  IndexName: ROLE_STATUS_INDEX,
                  KeyConditionExpression: "roleStatus = :roleStatus",
                  ExpressionAttributeValues: {
                    ":roleStatus": "VOLUNTEER#PENDING"
                  }
                })
              )
            ]);

          const pendingUsers = [
            ...(ngoResult.Items || []),
            ...(volunteerResult.Items || [])
          ];

          return response(200, {
            success: true,
            count: pendingUsers.length,
            data: pendingUsers
          });
        }

        // ------------------------------------------------
        // APPROVE / REJECT USER
        // ------------------------------------------------

        const targetUserId =
          event.pathParameters?.userId;

        if (
          !targetUserId ||
          targetUserId === userId
        ) {
          return errorResponse(
            400,
            "INVALID_TARGET_USER",
            "A valid different user ID is required."
          );
        }

        if (
          method === "POST" &&
          path === "/coordinator/users/{userId}/approve"
        ) {
          operation = "APPROVE_USER";


          const targetResult = await database.send(
  new GetCommand({
    TableName: tableName,
    Key: { userId: targetUserId }
  })
);

const target = targetResult.Item;

if (
  !target ||
  target.status !== "PENDING" ||
  !["NGO", "VOLUNTEER"].includes(target.role)
) {
  return errorResponse(
    409,
    "ACCOUNT_NOT_PENDING",
    "This account does not exist, is not eligible, or has already been reviewed."
  );
}

          const now = new Date().toISOString();

          const result = await database.send(
            new UpdateCommand({
              TableName: tableName,
              Key: { userId: targetUserId },

              UpdateExpression:
                "SET #status = :approved, #roleStatus = :roleStatus, approvedAt = :approvedAt, approvedBy = :approvedBy REMOVE rejectionReason",

              ConditionExpression:
                "#status = :pending AND #role = :targetRole",

              ExpressionAttributeNames: {
                "#status": "status",
                "#role": "role",
                "#roleStatus": "roleStatus"
              },

              ExpressionAttributeValues: {
                ":pending": "PENDING",
                ":approved": "APPROVED",
                ":targetRole": target.role,
                ":roleStatus": `${target.role}#APPROVED`,
                ":approvedAt": now,
                ":approvedBy": userId
              },

              ReturnValues: "ALL_NEW"
            })
          );

          return response(200, {
            success: true,
            message: "User approved successfully.",
            data: result.Attributes
          });
        }

        if (
          method === "POST" &&
          path === "/coordinator/users/{userId}/reject"
        ) {
          operation = "REJECT_USER";

          const targetResult = await database.send(
  new GetCommand({
    TableName: tableName,
    Key: { userId: targetUserId }
  })
);

const target = targetResult.Item;

if (
  !target ||
  target.status !== "PENDING" ||
  !["NGO", "VOLUNTEER"].includes(target.role)
) {
  return errorResponse(
    409,
    "ACCOUNT_NOT_PENDING",
    "This account does not exist, is not eligible, or has already been reviewed."
  );
}

          let body;

          try {
            body = JSON.parse(event.body || "{}");
          } catch {
            return errorResponse(
              400,
              "INVALID_JSON",
              "Request body must contain valid JSON."
            );
          }

          const rejectionReason =
            typeof body.reason === "string"
              ? body.reason.trim()
              : "";

          if (
            !rejectionReason ||
            rejectionReason.length > 500
          ) {
            return errorResponse(
              400,
              "INVALID_REJECTION_REASON",
              "A rejection reason is required and must be at most 500 characters."
            );
          }

          const now = new Date().toISOString();

          const result = await database.send(
            new UpdateCommand({
              TableName: tableName,
              Key: { userId: targetUserId },

              UpdateExpression:
                "SET #status = :rejected, #roleStatus = :roleStatus, rejectionReason = :reason, rejectedAt = :rejectedAt, rejectedBy = :rejectedBy",

              ConditionExpression:
  "#status = :pending AND #role = :targetRole",

              ExpressionAttributeNames: {
                "#status": "status",
                "#role": "role",
                "#roleStatus": "roleStatus"
              },

              ExpressionAttributeValues: {
                ":pending": "PENDING",
                ":rejected": "REJECTED",
                ":targetRole": target.role,
                ":roleStatus": `${target.role}#REJECTED`,
                ":reason": rejectionReason,
                ":rejectedAt": now,
                ":rejectedBy": userId
              },

              ReturnValues: "ALL_NEW"
            })
          );

          return response(200, {
            success: true,
            message: "User rejected successfully.",
            data: result.Attributes
          });
        }

        return errorResponse(
          404,
          "NOT_FOUND",
          "Coordinator endpoint not found."
        );
      }

      return errorResponse(
        404,
        "NOT_FOUND",
        "API endpoint not found."
      );

    } catch (error) {
      if (
        error.name === "ConditionalCheckFailedException"
      ) {
        if (operation === "CREATE_PROFILE") {
          return errorResponse(
            409,
            "PROFILE_ALREADY_EXISTS",
            "A profile already exists for this account."
          );
        }

        if (
          operation === "APPROVE_USER" ||
          operation === "REJECT_USER"
        ) {
          return errorResponse(
            409,
            "ACCOUNT_NOT_PENDING",
            "This account does not exist, is not eligible, or has already been reviewed."
          );
        }
      }

      console.error("User profile API error:", error);

      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "An unexpected server error occurred."
      );
    }
  };
};

// --------------------------------------------------
// LOCAL MOCK DATABASE
// --------------------------------------------------

const localUsers = new Map();

const localDatabase = {
  send: async (command) => {
    const input = command.input;

    if (command instanceof GetCommand) {
      return {
        Item: localUsers.get(input.Key.userId)
      };
    }

    if (command instanceof PutCommand) {
      const item = input.Item;

      if (localUsers.has(item.userId)) {
        const error = new Error("Profile already exists");
        error.name = "ConditionalCheckFailedException";
        throw error;
      }

      localUsers.set(item.userId, item);
      return {};
    }

    if (command instanceof QueryCommand) {
      const requestedRoleStatus =
        input.ExpressionAttributeValues[":roleStatus"];

      const Items = [...localUsers.values()].filter(
        (user) => user.roleStatus === requestedRoleStatus
      );

      return { Items };
    }

    if (command instanceof UpdateCommand) {
      const existing = localUsers.get(input.Key.userId);

      if (
        !existing ||
        existing.status !== "PENDING" ||
        !["NGO", "VOLUNTEER"].includes(existing.role)
      ) {
        const error = new Error("Account is not pending");
        error.name = "ConditionalCheckFailedException";
        throw error;
      }

      const values = input.ExpressionAttributeValues;

      if (input.UpdateExpression.includes("REMOVE rejectionReason")) {
        const updated = {
          ...existing,
          status: values[":approved"],
          roleStatus: values[":roleStatus"],
          approvedAt: values[":approvedAt"],
          approvedBy: values[":approvedBy"]
        };

        delete updated.rejectionReason;

        localUsers.set(input.Key.userId, updated);

        return { Attributes: updated };
      }

      const updated = {
        ...existing,
        status: values[":rejected"],
        roleStatus: values[":roleStatus"],
        rejectionReason: values[":reason"],
        rejectedAt: values[":rejectedAt"],
        rejectedBy: values[":rejectedBy"]
      };

      localUsers.set(input.Key.userId, updated);

      return { Attributes: updated };
    }

    throw new Error("Unsupported database command");
  }
};

const isLocal =
  process.env.AWS_SAM_LOCAL === "true" ||
  process.env.LOCAL_MOCK_DB === "true";

console.log(
  "Database mode:",
  isLocal ? "LOCAL MOCK" : "AWS DYNAMODB"
);

const database = isLocal ? localDatabase : docClient;

export const lambdaHandler = createHandler(
  database,
  TABLE_NAME
);