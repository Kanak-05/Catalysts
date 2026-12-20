
import { expect } from "chai";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { createHandler } from "../../app.mjs";

describe("Festive Food Rescue - User Profile API", function () {
  let users;
  let database;
  let handler;

  const makeEvent = (method, resource, body = undefined, claims = {}) => ({
    httpMethod: method,
    resource,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: {
      authorizer: {
        claims: {
          sub: "test-user-123",
          email: "test@example.com",
          email_verified: "true",
          ...claims
        }
      }
    }
  });

  beforeEach(() => {
    users = new Map();

    database = {
      send: async (command) => {
        if (command instanceof GetCommand) {
          return {
            Item: users.get(command.input.Key.userId)
          };
        }

        if (command instanceof PutCommand) {
          const item = command.input.Item;

          if (users.has(item.userId)) {
            const error = new Error("Profile already exists");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }

          users.set(item.userId, item);
          return {};
        }

        throw new Error("Unexpected DynamoDB command");
      }
    };

    handler = createHandler(database, "TestUsersTable");
  });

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
    expect(body.data.userId).to.equal("test-user-123");
  });

  it("creates an NGO profile with pending approval", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "NGO",
        fullName: "Test NGO"
      })
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(201);
    expect(body.data.status).to.equal("PENDING");
  });

  it("creates a volunteer profile with pending approval", async () => {
    const result = await handler(
      makeEvent("POST", "/users/profile", {
        role: "VOLUNTEER",
        fullName: "Test Volunteer"
      })
    );

    const body = JSON.parse(result.body);

    expect(result.statusCode).to.equal(201);
    expect(body.data.status).to.equal("PENDING");
  });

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

  it("rejects unauthenticated requests", async () => {
    const event = {
      httpMethod: "GET",
      resource: "/users/me",
      requestContext: {}
    };

    const result = await handler(event);

    expect(result.statusCode).to.equal(401);
  });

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

  it("retrieves the authenticated user's profile", async () => {
    users.set("test-user-123", {
      userId: "test-user-123",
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
    expect(body.data.userId).to.equal("test-user-123");
  });

  it("returns 404 when the profile does not exist", async () => {
    const result = await handler(
      makeEvent("GET", "/users/me")
    );

    expect(result.statusCode).to.equal(404);
  });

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

  it("rejects invalid JSON", async () => {
    const event = makeEvent("POST", "/users/profile");
    event.body = "{invalid-json";

    const result = await handler(event);

    expect(result.statusCode).to.equal(400);
  });
});
