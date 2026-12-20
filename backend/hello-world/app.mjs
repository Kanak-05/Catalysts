
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand
} from "@aws-sdk/lib-dynamodb";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.USERS_TABLE;

const allowedRoles = ["DONOR", "NGO", "VOLUNTEER"];

const response = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify(data)
});

export const createHandler = (database, tableName) => {
  return async (event) => {
    try {
      const method = event.httpMethod;
      const path = event.resource || event.path;

      // Read identity from API Gateway Cognito authorizer
      const claims =
        event.requestContext?.authorizer?.claims;

      if (!claims?.sub || !claims?.email) {
        return response(401, {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Valid Cognito authentication is required."
          }
        });
      }

      if (claims.email_verified !== "true") {
        return response(403, {
          success: false,
          error: {
            code: "EMAIL_NOT_VERIFIED",
            message: "Please verify your email before continuing."
          }
        });
      }

      const userId = claims.sub;
      const email = claims.email;

      // GET /users/me
      if (method === "GET" && path === "/users/me") {
        const result = await database.send(
          new GetCommand({
            TableName: tableName,
            Key: { userId }
          })
        );

        if (!result.Item) {
          return response(404, {
            success: false,
            error: {
              code: "PROFILE_NOT_FOUND",
              message: "User profile does not exist."
            }
          });
        }

        return response(200, {
          success: true,
          data: result.Item
        });
      }

      // POST /users/profile
      if (method === "POST" && path === "/users/profile") {
        let body;

        try {
          body = JSON.parse(event.body || "{}");
        } catch {
          return response(400, {
            success: false,
            error: {
              code: "INVALID_JSON",
              message: "Request body must contain valid JSON."
            }
          });
        }

        const role = body.role;
        const fullName =
          typeof body.fullName === "string"
            ? body.fullName.trim()
            : "";

        if (!allowedRoles.includes(role)) {
          return response(400, {
            success: false,
            error: {
              code: "INVALID_ROLE",
              message: "Select DONOR, NGO or VOLUNTEER."
            }
          });
        }

        if (!fullName || fullName.length > 100) {
          return response(400, {
            success: false,
            error: {
              code: "INVALID_NAME",
              message: "Full name is required and must be at most 100 characters."
            }
          });
        }

        const phone =
          typeof body.phone === "string"
            ? body.phone.trim()
            : undefined;

        if (phone && phone.length > 25) {
          return response(400, {
            success: false,
            error: {
              code: "INVALID_PHONE",
              message: "Phone number is too long."
            }
          });
        }

        const now = new Date().toISOString();

        const profile = {
          userId,
          email,
          fullName,
          role,
          status: role === "DONOR" ? "APPROVED" : "PENDING",
          ...(phone ? { phone } : {}),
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

      return response(404, {
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "API endpoint not found."
        }
      });

    } catch (error) {
      if (error.name === "ConditionalCheckFailedException") {
        return response(409, {
          success: false,
          error: {
            code: "PROFILE_ALREADY_EXISTS",
            message: "A profile already exists for this account."
          }
        });
      }

      console.error("User profile API error:", error);

      return response(500, {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected server error occurred."
        }
      });
    }
  };
};


const localUsers = new Map();

const localDatabase = {
  send: async (command) => {
    if (command instanceof GetCommand) {
      return {
        Item: localUsers.get(command.input.Key.userId)
      };
    }

    if (command instanceof PutCommand) {
      const item = command.input.Item;

      if (localUsers.has(item.userId)) {
        const error = new Error("Profile already exists");
        error.name = "ConditionalCheckFailedException";
        throw error;
      }

      localUsers.set(item.userId, item);
      return {};
    }

    throw new Error("Unsupported database command");
  }
};


const isLocal =
  process.env.AWS_SAM_LOCAL === "true" ||
  process.env.LOCAL_MOCK_DB === "true";

console.log("Database mode:", isLocal ? "LOCAL MOCK" : "AWS DYNAMODB");

const database = isLocal ? localDatabase : docClient;

export const lambdaHandler = createHandler(
  database,
  TABLE_NAME
);



