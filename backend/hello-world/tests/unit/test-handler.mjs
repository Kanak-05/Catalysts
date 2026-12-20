
import { expect } from "chai";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

import { createHandler } from "../../app.mjs";

describe("Festive Food Rescue - User Profile API", function () {
  let users;
  let database;
  let handler;

  const COORDINATOR_ID = "test-user-123";

  const makeEvent = (
    method,
    resource,
    body = undefined,
    claims = {},
    pathParameters = undefined
  ) => ({
    httpMethod: method,
    resource,
    body: body === undefined ? undefined : JSON.stringify(body),
    pathParameters,
    requestContext: {
      authorizer: {
        claims: {
          sub: COORDINATOR_ID,
          email: "test@example.com",
          email_verified: "true",
          ...claims
        }
      }
    }
  });

  const addCoordinator = () => {
    users.set(COORDINATOR_ID, {
      userId: COORDINATOR_ID,
      email: "coordinator@example.com",
      fullName: "Test Coordinator",
      role: "COORDINATOR",
      status: "APPROVED",
      roleStatus: "COORDINATOR#APPROVED"
    });
  };

  beforeEach(() => {
    users = new Map();

    database = {
      send: async (command) => {
        const input = command.input;

        // GET
        if (command instanceof GetCommand) {
          return {
            Item: users.get(input.Key.userId)
          };
        }

        // PUT
        if (command instanceof PutCommand) {
          const item = input.Item;

          if (users.has(item.userId)) {
            const error = new Error("Profile already exists");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }

          users.set(item.userId, item);
          return {};
        }

        // QUERY
        if (command instanceof QueryCommand) {
          const requestedRoleStatus =
            input.ExpressionAttributeValues[":roleStatus"];

          const Items = [...users.values()].filter(
            (user) => user.roleStatus === requestedRoleStatus
          );

          return { Items };
        }

        // UPDATE
        if (command instanceof UpdateCommand) {
          const existing = users.get(input.Key.userId);
          const values = input.ExpressionAttributeValues;

          if (
            !existing ||
            existing.status !== values[":pending"] ||
            existing.role !== values[":targetRole"]
          ) {
            const error = new Error("Account is not pending");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }

          let updated;

          // APPROVE
          if (input.UpdateExpression.includes("REMOVE rejectionReason")) {
            updated = {
              ...existing,
              status: values[":approved"],
              roleStatus: values[":roleStatus"],
              approvedAt: values[":approvedAt"],
              approvedBy: values[":approvedBy"]
            };

            delete updated.rejectionReason;
          } else {
            // REJECT
            updated = {
              ...existing,
              status: values[":rejected"],
              roleStatus: values[":roleStatus"],
              rejectionReason: values[":reason"],
              rejectedAt: values[":rejectedAt"],
              rejectedBy: values[":rejectedBy"]
            };
          }

          users.set(input.Key.userId, updated);

          return {
            Attributes: updated
          };
        }

        throw new Error("Unexpected DynamoDB command");
      }
    };

    handler = createHandler(database, "TestUsersTable");
  });

  // 1. Donor registration
  it("creates an automatically approved donor profile", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "DONOR",
        fullName: "Test Donor"
      })
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(201);
    expect(body.data.role).to.equal("DONOR");
    expect(body.data.status).to.equal("APPROVED");
    expect(body.data.roleStatus).to.equal("DONOR#APPROVED");
    expect(body.data.userId).to.equal(COORDINATOR_ID);
  });

  // 2. NGO registration
  it("creates an automatically approved NGO profile", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "NGO",
        fullName: "Test NGO"
      })
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(201);
    expect(body.data.status).to.equal("APPROVED");
    expect(body.data.roleStatus).to.equal("NGO#APPROVED");
  });

  // 3. Volunteer registration
  it("creates an automatically approved volunteer profile", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "VOLUNTEER",
        fullName: "Test Volunteer"
      })
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(201);
    expect(body.data.status).to.equal("APPROVED");
    expect(body.data.roleStatus).to.equal("VOLUNTEER#APPROVED");
  });

  // 4. Coordinator public registration
  it("rejects public coordinator registration", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "COORDINATOR",
        fullName: "Test Coordinator"
      })
    );

    expect(result.statusCode).to.equal(400);
    expect(JSON.parse(result.body).error.code)
      .to.equal("INVALID_ROLE");
  });

  // 5. Unauthenticated request
  it("rejects unauthenticated requests", async () => {
    const event = {
      httpMethod: "GET",
      resource: "/users/me",
      requestContext: {}
    };

    const result = await handler(event);

    expect(result.statusCode).to.equal(401);
  });

  // 6. Unverified email
  it("rejects unverified email addresses", async () => {
    const result = await handler(
      makeEvent(
        "GET",
        "/users/me",
        undefined,
        { email_verified: "false" }
      )
    );

    expect(result.statusCode).to.equal(403);
  });

  // 7. Retrieve profile
  it("retrieves the authenticated user's profile", async () => {
    users.set(COORDINATOR_ID, {
      userId: COORDINATOR_ID,
      email: "test@example.com",
      fullName: "Test Donor",
      role: "DONOR",
      status: "APPROVED"
    });

    const result = await handler(
      makeEvent("GET", "/users/me")
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.data.userId).to.equal(COORDINATOR_ID);
  });

  // 8. Missing profile
  it("returns 404 when the profile does not exist", async () => {
    const result = await handler(
      makeEvent("GET", "/users/me")
    );

    expect(result.statusCode).to.equal(404);
  });

  // 9. Duplicate profile
  it("prevents duplicate profile creation", async () => {
    const event = makeEvent("POST", "/users/profile", {
      role: "DONOR",
      fullName: "Test Donor"
    });

    await handler(event);

    const result = await handler(event);

    expect(result.statusCode).to.equal(409);
    expect(JSON.parse(result.body).error.code)
      .to.equal("PROFILE_ALREADY_EXISTS");
  });

  // 10. Invalid JSON
  it("rejects invalid JSON", async () => {
    const event = makeEvent("POST", "/users/profile");
    event.body = "{invalid-json";

    const result = await handler(event);

    expect(result.statusCode).to.equal(400);
  });

  // 11. Boolean email verification
  it("accepts boolean true for email verification", async () => {
    const result = await handler(
      makeEvent(
        "POST",
        "/users/profile",
        {
          role: "DONOR",
          fullName: "Verified Donor"
        },
        { email_verified: true }
      )
    );

    expect(result.statusCode).to.equal(201);
  });

  // 12. Missing Cognito user ID
  it("rejects requests with a missing Cognito user ID", async () => {
    const result = await handler(
      makeEvent(
        "GET",
        "/users/me",
        undefined,
        { sub: undefined }
      )
    );

    expect(result.statusCode).to.equal(401);
  });

  // 13. Missing email claim
  it("rejects requests with a missing email claim", async () => {
    const result = await handler(
      makeEvent(
        "GET",
        "/users/me",
        undefined,
        { email: undefined }
      )
    );

    expect(result.statusCode).to.equal(401);
  });

  // 14. Role mismatch during login
  it("rejects login when the selected role does not match the profile", async () => {
    users.set(COORDINATOR_ID, {
      userId: COORDINATOR_ID,
      email: "test@example.com",
      fullName: "Test NGO",
      role: "NGO",
      status: "PENDING"
    });

    const event = makeEvent("GET", "/users/me");
    event.queryStringParameters = { role: "DONOR" };

    const result = await handler(event);

    expect(result.statusCode).to.equal(403);
    expect(JSON.parse(result.body).error.code)
      .to.equal("ROLE_MISMATCH");
  });

  // 15. Pending NGO can retrieve own approval status
  it("allows pending NGO users to retrieve their own approval status", async () => {
    users.set(COORDINATOR_ID, {
      userId: COORDINATOR_ID,
      email: "test@example.com",
      fullName: "Test NGO",
      role: "NGO",
      status: "PENDING"
    });

    const result = await handler(
      makeEvent("GET", "/users/me")
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.data.role).to.equal("NGO");
    expect(body.data.status).to.equal("PENDING");
  });

  // 16. Coordinator pending users
  it("allows coordinator to view pending NGO and volunteer users", async () => {
    addCoordinator();

    users.set("ngo-001", {
      userId: "ngo-001",
      fullName: "Pending NGO",
      role: "NGO",
      status: "PENDING",
      roleStatus: "NGO#PENDING"
    });

    users.set("volunteer-001", {
      userId: "volunteer-001",
      fullName: "Pending Volunteer",
      role: "VOLUNTEER",
      status: "PENDING",
      roleStatus: "VOLUNTEER#PENDING"
    });

    const result = await handler(
      makeEvent("GET", "/coordinator/pending-users")
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.count).to.equal(2);
  });

  // 17. Approve NGO
  it("allows coordinator to approve a pending NGO", async () => {
    addCoordinator();

    users.set("ngo-001", {
      userId: "ngo-001",
      fullName: "Pending NGO",
      role: "NGO",
      status: "PENDING",
      roleStatus: "NGO#PENDING"
    });

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/approve",
        undefined,
        {},
        { userId: "ngo-001" }
      )
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.data.status).to.equal("APPROVED");
    expect(body.data.roleStatus).to.equal("NGO#APPROVED");
    expect(body.data.approvedBy).to.equal(COORDINATOR_ID);
  });

  // 18. Approve volunteer
  it("allows coordinator to approve a pending volunteer", async () => {
    addCoordinator();

    users.set("volunteer-001", {
      userId: "volunteer-001",
      fullName: "Pending Volunteer",
      role: "VOLUNTEER",
      status: "PENDING",
      roleStatus: "VOLUNTEER#PENDING"
    });

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/approve",
        undefined,
        {},
        { userId: "volunteer-001" }
      )
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.data.status).to.equal("APPROVED");
    expect(body.data.roleStatus).to.equal("VOLUNTEER#APPROVED");
  });

  // 19. Reject NGO
  it("allows coordinator to reject a pending NGO with a reason", async () => {
    addCoordinator();

    users.set("ngo-002", {
      userId: "ngo-002",
      fullName: "Another NGO",
      role: "NGO",
      status: "PENDING",
      roleStatus: "NGO#PENDING"
    });

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/reject",
        { reason: "Incomplete registration details" },
        {},
        { userId: "ngo-002" }
      )
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(200);
    expect(body.data.status).to.equal("REJECTED");
    expect(body.data.roleStatus).to.equal("NGO#REJECTED");
    expect(body.data.rejectionReason)
      .to.equal("Incomplete registration details");
  });

  // 20. Reject without reason
  it("rejects a Coordinator rejection request without a reason", async () => {
    addCoordinator();

    users.set("ngo-003", {
      userId: "ngo-003",
      fullName: "Another NGO",
      role: "NGO",
      status: "PENDING",
      roleStatus: "NGO#PENDING"
    });

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/reject",
        { reason: "" },
        {},
        { userId: "ngo-003" }
      )
    );

    expect(result.statusCode).to.equal(400);
    expect(JSON.parse(result.body).error.code)
      .to.equal("INVALID_REJECTION_REASON");
  });

  // 21. Non-coordinator cannot access Coordinator API
  it("prevents a donor from accessing Coordinator APIs", async () => {
    users.set(COORDINATOR_ID, {
      userId: COORDINATOR_ID,
      email: "test@example.com",
      fullName: "Test Donor",
      role: "DONOR",
      status: "APPROVED"
    });

    const result = await handler(
      makeEvent("GET", "/coordinator/pending-users")
    );

    expect(result.statusCode).to.equal(403);
  });

  // 22. Cannot approve already reviewed user
  it("prevents approval of an already approved account", async () => {
    addCoordinator();

    users.set("ngo-004", {
      userId: "ngo-004",
      fullName: "Approved NGO",
      role: "NGO",
      status: "APPROVED",
      roleStatus: "NGO#APPROVED"
    });

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/approve",
        undefined,
        {},
        { userId: "ngo-004" }
      )
    );

    expect(result.statusCode).to.equal(409);
    expect(JSON.parse(result.body).error.code)
      .to.equal("ACCOUNT_NOT_PENDING");
  });

  // 23. Cannot approve missing user
  it("returns 409 when the target user does not exist", async () => {
    addCoordinator();

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/approve",
        undefined,
        {},
        { userId: "missing-user" }
      )
    );

    expect(result.statusCode).to.equal(409);
  });

  // 24. Cannot approve self
  it("prevents coordinator from approving their own account", async () => {
    addCoordinator();

    const result = await handler(
      makeEvent(
        "POST",
        "/coordinator/users/{userId}/approve",
        undefined,
        {},
        { userId: COORDINATOR_ID }
      )
    );

    expect(result.statusCode).to.equal(400);
  });
});
