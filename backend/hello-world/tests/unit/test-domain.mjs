import { expect } from "chai";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";
import { createHandler } from "../../app.mjs";

describe("Festive Food Rescue - Domain integration", function () {
  let users;
  let tables;
  let handler;

  const tablesConfig = {
    donations: "Donations",
    requests: "Requests",
    assignments: "Assignments",
    events: "Events",
    notifications: "Notifications"
  };

  const event = (userId, role, method, resource, body, pathParameters) => ({
    httpMethod: method,
    resource,
    pathParameters,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: {
      authorizer: {
        claims: {
          sub: userId,
          email: `${role.toLowerCase()}@example.com`,
          email_verified: "true"
        }
      }
    }
  });

  beforeEach(() => {
    users = new Map();
    tables = {
      Donations: new Map(),
      Requests: new Map(),
      Assignments: new Map(),
      Events: new Map(),
      Notifications: new Map()
    };

    users.set("donor", { userId: "donor", fullName: "Donor One", email: "donor@example.com", role: "DONOR", status: "APPROVED" });
    users.set("ngo", { userId: "ngo", fullName: "NGO One", email: "ngo@example.com", role: "NGO", status: "APPROVED" });
    users.set("ngo2", { userId: "ngo2", fullName: "NGO Two", email: "ngo2@example.com", role: "NGO", status: "APPROVED" });
    users.set("volunteer", { userId: "volunteer", fullName: "Volunteer One", email: "volunteer@example.com", role: "VOLUNTEER", status: "APPROVED" });
    users.set("volunteer2", { userId: "volunteer2", fullName: "Volunteer Two", email: "volunteer2@example.com", role: "VOLUNTEER", status: "APPROVED" });
    users.set("coordinator", { userId: "coordinator", fullName: "Coordinator", email: "coordinator@example.com", role: "COORDINATOR", status: "APPROVED" });

    const database = {
      send: async (command) => {
        if (command instanceof TransactWriteCommand) {
          const itemMap = (tableName, key) =>
            tableName === "Users" ? users.get(key.userId) : tables[tableName]?.get(Object.values(key)[0]);
          const keyFor = (tableName, item) => {
            if (tableName === "Users") return { userId: item.userId };
            const key = ["notificationId", "eventId", "assignmentId", "requestId", "donationId"]
              .find((candidate) => item[candidate] !== undefined);
            return { [key]: item[key] };
          };
          const failed = () => {
            const error = new Error("Transaction cancelled");
            error.name = "TransactionCanceledException";
            throw error;
          };
          for (const transaction of command.input.TransactItems) {
            if (transaction.ConditionCheck) {
              const { TableName, Key, ConditionExpression, ExpressionAttributeValues } = transaction.ConditionCheck;
              const existing = itemMap(TableName, Key);
              if (!existing || (ConditionExpression.includes("#status") &&
                existing.status !== ExpressionAttributeValues[":approved"])) failed();
            }
            if (transaction.Put?.ConditionExpression?.includes("attribute_not_exists")) {
              const { TableName, Item } = transaction.Put;
              if (itemMap(TableName, keyFor(TableName, Item))) failed();
            }
            if (transaction.Update) {
              const { TableName, Key, ConditionExpression, ExpressionAttributeValues, ExpressionAttributeNames } = transaction.Update;
              const existing = itemMap(TableName, Key);
              if (!existing) failed();
              if (ConditionExpression?.includes("remainingQuantity >= :quantity") &&
                existing.remainingQuantity < ExpressionAttributeValues[":quantity"]) failed();
              if (ConditionExpression?.includes("#status = :available") && existing.status !== ExpressionAttributeValues[":available"]) failed();
              if (ConditionExpression?.includes("#status = :pending") && existing.status !== ExpressionAttributeValues[":pending"]) failed();
              if (ConditionExpression?.includes("#status = :previous") && existing.status !== ExpressionAttributeValues[":previous"]) failed();
              if (ConditionExpression?.includes("#quantity = :expectedQuantity") &&
                existing.quantity !== ExpressionAttributeValues[":expectedQuantity"]) failed();
              if (ConditionExpression?.includes("#remaining = :expectedRemaining") &&
                existing.remainingQuantity !== ExpressionAttributeValues[":expectedRemaining"]) failed();
              if (ConditionExpression?.includes("remainingQuantity = quantity") &&
                existing.remainingQuantity !== existing.quantity) failed();
              if (ConditionExpression?.includes("attribute_not_exists(activeAssignmentId)") && existing.activeAssignmentId) failed();
              if (ConditionExpression?.includes("activeAssignmentId = :assignmentId") &&
                existing.activeAssignmentId !== ExpressionAttributeValues[":assignmentId"]) failed();
            }
          }
          for (const transaction of command.input.TransactItems) {
            if (transaction.Put) {
              const { TableName, Item } = transaction.Put;
              const key = keyFor(TableName, Item);
              if (TableName === "Users") users.set(key.userId, Item);
              else tables[TableName].set(Object.values(key)[0], Item);
            }
            if (transaction.Update) {
              const { TableName, Key, UpdateExpression, ExpressionAttributeValues, ExpressionAttributeNames } = transaction.Update;
              const original = itemMap(TableName, Key);
              const updated = { ...original };
              if (UpdateExpression.includes("remainingQuantity = remainingQuantity -")) {
                updated.remainingQuantity -= ExpressionAttributeValues[":quantity"];
              } else if (UpdateExpression.includes("remainingQuantity = remainingQuantity +")) {
                updated.remainingQuantity += ExpressionAttributeValues[":quantity"];
              }
              if (UpdateExpression.includes("#status")) {
                updated[ExpressionAttributeNames["#status"]] = ExpressionAttributeValues[":status"];
              }
              if (UpdateExpression.includes("activeAssignmentId =")) updated.activeAssignmentId = ExpressionAttributeValues[":assignmentId"];
              if (UpdateExpression.includes("REMOVE activeAssignmentId")) delete updated.activeAssignmentId;
              if (ExpressionAttributeValues[":now"]) updated.updatedAt = ExpressionAttributeValues[":now"];
              if (TableName === "Users") users.set(Key.userId, updated);
              else tables[TableName].set(Object.values(Key)[0], updated);
            }
          }
          return {};
        }
        if (command instanceof GetCommand) {
          if (command.input.TableName === "Users") {
            return { Item: users.get(command.input.Key.userId) };
          }
          const table = tables[command.input.TableName];
          const key = Object.values(command.input.Key)[0];
          const keyName = Object.keys(command.input.Key)[0];
          return { Item: table?.get(command.input.Key[keyName] || key) };
        }
        if (command instanceof PutCommand) {
          const table = tables[command.input.TableName];
          const item = command.input.Item;
          const keyName = Object.keys(item).find((name) =>
            ["donationId", "requestId", "assignmentId", "eventId", "notificationId"].includes(name)
          );
          table.set(item[keyName], item);
          return {};
        }
        if (command instanceof ScanCommand) {
          const table = tables[command.input.TableName];
          return { Items: table ? [...table.values()] : [] };
        }
        if (command instanceof QueryCommand) {
          const table = tables[command.input.TableName];
          const expressionName = Object.values(command.input.ExpressionAttributeNames || {})[0];
          const value = Object.values(command.input.ExpressionAttributeValues || {})[0];
          return {
            Items: table ? [...table.values()].filter((item) => item[expressionName] === value) : []
          };
        }
        if (command instanceof UpdateCommand) {
          const tableName = command.input.TableName;
          const table = tables[tableName];
          const keyName = Object.keys(command.input.Key)[0];
          const existing = table.get(command.input.Key[keyName]);
          if (!existing) {
            const error = new Error("missing");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }
          const updated = { ...existing };
          const values = command.input.ExpressionAttributeValues || {};
          const condition = command.input.ConditionExpression || "";
          if (condition.includes("#status = :available") && existing.status !== values[":available"]) {
            const error = new Error("status changed");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }
          if (condition.includes("remainingQuantity = quantity") && existing.remainingQuantity !== existing.quantity) {
            const error = new Error("quantity changed");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }
          if (condition.includes("#quantity = :expectedQuantity") && existing.quantity !== values[":expectedQuantity"]) {
            const error = new Error("quantity changed");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }
          if (condition.includes("#remaining = :expectedRemaining") && existing.remainingQuantity !== values[":expectedRemaining"]) {
            const error = new Error("quantity changed");
            error.name = "ConditionalCheckFailedException";
            throw error;
          }
          if (command.input.UpdateExpression.includes("remainingQuantity = remainingQuantity -")) {
            if (updated.remainingQuantity < values[":quantity"]) {
              const error = new Error("quantity");
              error.name = "ConditionalCheckFailedException";
              throw error;
            }
            updated.remainingQuantity -= values[":quantity"];
          }
          if (values[":status"]) updated.status = values[":status"];
          if (values[":read"] !== undefined) updated.read = values[":read"];
          if (values[":cancelled"]) updated.status = values[":cancelled"];
          if (values[":approved"] || values[":rejected"]) updated.status = values[":approved"] || values[":rejected"];
          if (values[":name"]) updated.name = values[":name"];
          if (values[":location"]) updated.location = values[":location"];
          if (values[":category"]) updated.category = values[":category"];
          if (values[":preparedAt"]) updated.preparedAt = values[":preparedAt"];
          if (values[":expiryAt"]) updated.expiryAt = values[":expiryAt"];
          if (values[":safetyNotes"] !== undefined) updated.safetyNotes = values[":safetyNotes"];
          if (values[":quantity"] && command.input.UpdateExpression.includes("#quantity")) {
            updated.quantity = values[":quantity"];
            updated.remainingQuantity = values[":remaining"];
          }
          if (values[":now"]) updated.updatedAt = values[":now"];
          table.set(command.input.Key[keyName], updated);
          return { Attributes: updated };
        }
        throw new Error("Unexpected command");
      }
    };
    handler = createHandler(database, "Users", tablesConfig);
  });

  it("runs a complete donor, NGO, coordinator, volunteer and delivery workflow", async () => {
    const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
      name: "Festival Meals",
      quantity: 20,
      location: "Pune",
      category: "Meals",
      expiryAt: new Date(Date.now() + 86400000).toISOString()
    }));
    expect(donationResult.statusCode).to.equal(201);
    const donation = JSON.parse(donationResult.body).data;

    const requestResult = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 12,
      beneficiaries: 12
    }));
    expect(requestResult.statusCode).to.equal(201);
    const request = JSON.parse(requestResult.body).data;

    const duplicate = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 2
    }));
    expect(duplicate.statusCode).to.equal(409);

    const approved = await handler(event("coordinator", "COORDINATOR", "POST",
      "/ngo-requests/{requestId}/decision", { status: "APPROVED" }, { requestId: request.requestId }));
    expect(approved.statusCode).to.equal(200);

    const assignment = await handler(event("coordinator", "COORDINATOR", "POST", "/assignments", {
      requestId: request.requestId,
      volunteerId: "volunteer"
    }));
    expect(assignment.statusCode).to.equal(201);
    const assigned = JSON.parse(assignment.body).data;

    const invalidTransition = await handler(event("volunteer", "VOLUNTEER", "POST",
      "/assignments/{assignmentId}/status", { status: "PICKED_UP" }, { assignmentId: assigned.assignmentId }));
    expect(invalidTransition.statusCode).to.equal(409);
    const otherVolunteer = await handler(event("volunteer2", "VOLUNTEER", "POST",
      "/assignments/{assignmentId}/status", { status: "ACCEPTED" }, { assignmentId: assigned.assignmentId }));
    expect(otherVolunteer.statusCode).to.equal(403);

    const double = await handler(event("coordinator", "COORDINATOR", "POST", "/assignments", {
      requestId: request.requestId,
      volunteerId: "volunteer"
    }));
    expect(double.statusCode).to.equal(409);

    for (const status of ["ACCEPTED", "PICKED_UP", "IN_TRANSIT", "DELIVERED"]) {
      const update = await handler(event("volunteer", "VOLUNTEER", "POST",
        "/assignments/{assignmentId}/status", { status }, { assignmentId: assigned.assignmentId }));
      expect(update.statusCode).to.equal(200);
    }

    const tracking = await handler(event("coordinator", "COORDINATOR", "GET", "/tracking"));
    expect(tracking.statusCode).to.equal(200);
    expect(JSON.parse(tracking.body).data[0].timeline).to.have.length(5);

    for (const [userId, role, route] of [
      ["ngo", "NGO", "/assignments/ngo"],
      ["donor", "DONOR", "/assignments/donor"],
      ["volunteer", "VOLUNTEER", "/assignments/mine"]
    ]) {
      const visible = await handler(event(userId, role, "GET", route));
      expect(visible.statusCode).to.equal(200);
      expect(JSON.parse(visible.body).data[0].status).to.equal("DELIVERED");
      expect(JSON.parse(visible.body).data[0].timeline).to.have.length(5);
    }

    let donorDeliveryNotification;
    let coordinatorNotification;
    for (const [userId, role] of [
      ["donor", "DONOR"],
      ["ngo", "NGO"],
      ["volunteer", "VOLUNTEER"],
      ["coordinator", "COORDINATOR"]
    ]) {
      const inbox = await handler(event(userId, role, "GET", "/notifications"));
      expect(inbox.statusCode).to.equal(200);
      const notifications = JSON.parse(inbox.body).data;
      expect(notifications.length).to.be.greaterThan(0);
      if (userId === "donor" || userId === "ngo") {
        expect(notifications.some((item) => item.category === "delivery")).to.equal(true);
        if (userId === "donor") donorDeliveryNotification = notifications.find((item) => item.category === "delivery");
      }
      if (userId === "coordinator") coordinatorNotification = notifications[0];
    }

    const forbiddenRead = await handler(event("donor", "DONOR", "POST",
      "/notifications/{notificationId}/read", undefined,
      { notificationId: coordinatorNotification.notificationId }));
    expect(forbiddenRead.statusCode).to.equal(403);
    const read = await handler(event("donor", "DONOR", "POST",
      "/notifications/{notificationId}/read", undefined,
      { notificationId: donorDeliveryNotification.notificationId }));
    expect(read.statusCode).to.equal(200);
    expect(tables.Notifications.get(donorDeliveryNotification.notificationId).read).to.equal(true);
  });

  it("prevents quantity over-allocation", async () => {
    const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
      name: "Small Donation",
      quantity: 5,
      location: "Pune",
      expiryAt: new Date(Date.now() + 86400000).toISOString()
    }));
    const donation = JSON.parse(donationResult.body).data;
    const result = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 6
    }));
    expect(result.statusCode).to.equal(409);
  });

  it("atomically prevents concurrent NGO requests from over-reserving a donation", async () => {
    const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
      name: "Concurrent Requests",
      quantity: 5,
      location: "Pune",
      expiryAt: new Date(Date.now() + 86400000).toISOString()
    }));
    const donation = JSON.parse(donationResult.body).data;
    const makeRequest = (ngoId) => handler(event(ngoId, "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 4
    }));
    const results = await Promise.all([makeRequest("ngo"), makeRequest("ngo2")]);
    expect(results.map((result) => result.statusCode).sort()).to.deep.equal([201, 409]);
    expect(tables.Donations.get(donation.donationId).remainingQuantity).to.equal(1);
  });

  it("releases reserved donation quantity when a Coordinator rejects a request", async () => {
    const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
      name: "Rejected Request",
      quantity: 5,
      location: "Pune",
      expiryAt: new Date(Date.now() + 86400000).toISOString()
    }));
    const donation = JSON.parse(donationResult.body).data;
    const requestResult = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 3
    }));
    const request = JSON.parse(requestResult.body).data;
    expect(tables.Donations.get(donation.donationId).remainingQuantity).to.equal(2);

    const rejected = await handler(event("coordinator", "COORDINATOR", "POST",
      "/ngo-requests/{requestId}/decision", { status: "REJECTED" }, { requestId: request.requestId }));
    expect(rejected.statusCode).to.equal(200);
    expect(tables.Donations.get(donation.donationId).remainingQuantity).to.equal(5);
  });

  it("supports donor edits and only cancels donations with no active reservations", async () => {
    const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
      name: "Editable Donation",
      quantity: 5,
      location: "Pune",
      expiryAt: new Date(Date.now() + 86400000).toISOString()
    }));
    const donation = JSON.parse(donationResult.body).data;
    const edited = await handler(event("donor", "DONOR", "PATCH", "/donations/{donationId}", {
      category: "Produce",
      quantity: 6
    }, { donationId: donation.donationId }));
    expect(edited.statusCode).to.equal(200);
    expect(JSON.parse(edited.body).data.category).to.equal("Produce");

    const requested = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
      donationId: donation.donationId,
      quantity: 2
    }));
    expect(requested.statusCode).to.equal(201);
    const belowAllocated = await handler(event("donor", "DONOR", "PATCH", "/donations/{donationId}", {
      quantity: 1
    }, { donationId: donation.donationId }));
    expect(belowAllocated.statusCode).to.equal(409);

    const cancelledWhileReserved = await handler(event("donor", "DONOR", "DELETE",
      "/donations/{donationId}", undefined, { donationId: donation.donationId }));
    expect(cancelledWhileReserved.statusCode).to.equal(409);
  });

  it("prevents one volunteer from receiving overlapping active assignments", async () => {
    const requests = [];
    for (const name of ["First delivery", "Second delivery"]) {
      const donationResult = await handler(event("donor", "DONOR", "POST", "/donations", {
        name,
        quantity: 4,
        location: "Pune",
        expiryAt: new Date(Date.now() + 86400000).toISOString()
      }));
      const donation = JSON.parse(donationResult.body).data;
      const requestResult = await handler(event("ngo", "NGO", "POST", "/ngo-requests", {
        donationId: donation.donationId,
        quantity: 2
      }));
      requests.push(JSON.parse(requestResult.body).data);
    }
    for (const request of requests) {
      const decision = await handler(event("coordinator", "COORDINATOR", "POST",
        "/ngo-requests/{requestId}/decision", { status: "APPROVED" }, { requestId: request.requestId }));
      expect(decision.statusCode).to.equal(200);
    }
    const first = await handler(event("coordinator", "COORDINATOR", "POST", "/assignments", {
      requestId: requests[0].requestId,
      volunteerId: "volunteer"
    }));
    expect(first.statusCode).to.equal(201);
    const second = await handler(event("coordinator", "COORDINATOR", "POST", "/assignments", {
      requestId: requests[1].requestId,
      volunteerId: "volunteer"
    }));
    expect(second.statusCode).to.equal(409);
  });

  it("enforces role permissions and donor ownership", async () => {
    const ngoCreates = await handler(event("ngo", "NGO", "POST", "/donations", { name: "Bad", quantity: 1, location: "Pune", expiryAt: new Date(Date.now() + 86400000).toISOString() }));
    expect(ngoCreates.statusCode).to.equal(403);

    const donorDonation = await handler(event("donor", "DONOR", "POST", "/donations", { name: "Owned", quantity: 1, location: "Pune", expiryAt: new Date(Date.now() + 86400000).toISOString() }));
    const donation = JSON.parse(donorDonation.body).data;
    const wrongOwner = await handler(event("ngo", "NGO", "DELETE", "/donations/{donationId}", undefined, { donationId: donation.donationId }));
    expect(wrongOwner.statusCode).to.equal(403);
  });
});
