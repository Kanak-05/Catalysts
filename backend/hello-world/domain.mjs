import {
  GetCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

import { authorizeRole, authorizeCoordinator } from "./shared/authorization.mjs";

const response = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS"
  },
  body: JSON.stringify(data)
});

const errorResponse = (statusCode, code, message) =>
  response(statusCode, { success: false, error: { code, message } });

const uuid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const safeJson = (event) => {
  try {
    return JSON.parse(event.body || "{}");
  } catch {
    return null;
  }
};

const text = (value, max = 500) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max
    ? value.trim()
    : null;

const positiveInteger = (value) =>
  typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;

const notificationWrite = (tables, notification) => ({
  Put: {
    TableName: tables.notifications,
    Item: {
    notificationId: uuid(),
    recipientId: notification.recipientId,
    category: notification.category,
    title: notification.title,
    message: notification.message,
    targetPage: notification.targetPage || null,
    read: false,
    createdAt: new Date().toISOString()
    }
  }
});

const getUser = async (database, usersTable, userId) => {
  const result = await database.send(new GetCommand({
    TableName: usersTable,
    Key: { userId }
  }));
  return result.Item;
};

const sendByIndex = async (database, tableName, indexName, name, value) =>
  database.send(new QueryCommand({
    TableName: tableName,
    IndexName: indexName,
    KeyConditionExpression: "#name = :value",
    ExpressionAttributeNames: { "#name": name },
    ExpressionAttributeValues: { ":value": value }
  }));

const withTimeline = async (database, tables, assignments) =>
  Promise.all(assignments.map(async (assignment) => {
    const result = await sendByIndex(
      database,
      tables.events,
      "AssignmentIndex",
      "assignmentId",
      assignment.assignmentId
    );
    return {
      ...assignment,
      timeline: (result.Items || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    };
  }));

export const createDomainHandler = (database, usersTable, tables) =>
  async (event) => {
    const method = event.httpMethod;
    const path = event.resource || event.path;
    const claims = event.requestContext?.authorizer?.claims;

    if (typeof claims?.sub !== "string" || !claims.sub.trim()) {
      return errorResponse(401, "UNAUTHORIZED", "Valid authentication is required.");
    }

    const userId = claims.sub;
    const user = await getUser(database, usersTable, userId);
    if (!user) {
      return errorResponse(403, "PROFILE_NOT_FOUND", "Create an approved user profile first.");
    }

    const now = () => new Date().toISOString();

    if (method === "GET" && path === "/donations") {
      if (!["NGO", "COORDINATOR"].includes(user.role)) {
        return errorResponse(403, "ROLE_MISMATCH", "Only NGOs and Coordinators can browse donations.");
      }
      const permission = authorizeRole(user, user.role);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await database.send(new ScanCommand({ TableName: tables.donations }));
      const items = user.role === "COORDINATOR"
        ? result.Items || []
        : (result.Items || []).filter((item) =>
          item.status === "AVAILABLE" &&
          item.remainingQuantity > 0 &&
          new Date(item.expiryAt) > new Date()
        );
      return response(200, { success: true, data: items });
    }

    if (method === "POST" && path === "/donations") {
      const permission = authorizeRole(user, "DONOR");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const body = safeJson(event);
      if (!body) return errorResponse(400, "INVALID_JSON", "Request body must contain valid JSON.");
      const name = text(body.name, 150);
      const location = text(body.location, 300);
      const quantity = positiveInteger(body.quantity);
      const category = text(body.category, 50);
      const expiryAt = text(body.expiryAt, 50);
      if (!name || !location || !quantity || !expiryAt) {
        return errorResponse(400, "INVALID_DONATION", "Name, location, quantity and expiryAt are required.");
      }
      const expiry = new Date(expiryAt);
      if (Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
        return errorResponse(400, "INVALID_EXPIRY", "Expiry time must be in the future.");
      }
      const preparedAt = body.preparedAt === undefined ? now() : text(body.preparedAt, 50);
      if (!preparedAt) {
        return errorResponse(400, "INVALID_PREPARATION_TIME", "Preparation time is invalid.");
      }
      const prepared = new Date(preparedAt);
      if (Number.isNaN(prepared.getTime()) || prepared > new Date() || prepared >= expiry) {
        return errorResponse(400, "INVALID_PREPARATION_TIME", "Preparation time must be valid, not in the future, and before expiry.");
      }
      const donation = {
        donationId: uuid(),
        donorId: userId,
        donorName: user.fullName,
        name,
        quantity,
        remainingQuantity: quantity,
        location,
        category: category || "Meals",
        preparedAt,
        expiryAt: expiry.toISOString(),
        safetyNotes: text(body.safetyNotes, 1000) || null,
        status: "AVAILABLE",
        createdAt: now(),
        updatedAt: now()
      };
      await database.send(new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tables.donations,
              Item: donation,
              ConditionExpression: "attribute_not_exists(donationId)"
            }
          },
          notificationWrite(tables, {
            recipientId: "COORDINATOR", category: "donation",
            title: "New food donation",
            message: `${donation.donorName} submitted ${quantity} meals of ${name}.`,
            targetPage: "Food Donations"
          })
        ]
      }));
      return response(201, { success: true, data: donation });
    }

    if ((method === "PATCH" || method === "DELETE") && path === "/donations/{donationId}") {
      const permission = authorizeRole(user, "DONOR");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const donationId = event.pathParameters?.donationId;
      const result = await database.send(new GetCommand({
        TableName: tables.donations,
        Key: { donationId }
      }));
      const donation = result.Item;
      if (!donation) return errorResponse(404, "DONATION_NOT_FOUND", "Donation does not exist.");
      if (donation.donorId !== userId) return errorResponse(403, "FORBIDDEN", "You cannot modify another donor's donation.");
      if (donation.status !== "AVAILABLE") return errorResponse(409, "DONATION_NOT_EDITABLE", "Only available donations can be modified.");
      if (method === "DELETE") {
        if (donation.remainingQuantity !== donation.quantity) {
          return errorResponse(409, "DONATION_HAS_REQUESTS", "A donation with allocated requests cannot be cancelled.");
        }
        try {
          await database.send(new UpdateCommand({
          TableName: tables.donations,
          Key: { donationId },
          UpdateExpression: "SET #status = :cancelled, updatedAt = :now",
          ConditionExpression: "#status = :available AND remainingQuantity = quantity",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":available": "AVAILABLE",
            ":cancelled": "CANCELLED",
            ":now": now()
          },
          ReturnValues: "ALL_NEW"
          }));
        } catch (caught) {
          if (caught?.name === "ConditionalCheckFailedException") {
          return errorResponse(409, "DONATION_CHANGED", "The donation changed or was requested; refresh before cancelling.");
          }
          throw caught;
        }
        return response(200, { success: true, message: "Donation cancelled." });
      }
      const body = safeJson(event);
      if (!body) return errorResponse(400, "INVALID_JSON", "Request body must contain valid JSON.");
      const values = {};
      const names = { "#status": "status" };
      values[":available"] = "AVAILABLE";
      const expressions = [];
      if (body.name !== undefined) {
        if (!text(body.name, 150)) return errorResponse(400, "INVALID_DONATION", "Name is invalid.");
        names["#name"] = "name"; values[":name"] = text(body.name, 150); expressions.push("#name = :name");
      }
      if (body.location !== undefined) {
        if (!text(body.location, 300)) return errorResponse(400, "INVALID_DONATION", "Location is invalid.");
        names["#location"] = "location"; values[":location"] = text(body.location, 300); expressions.push("#location = :location");
      }
      if (body.quantity !== undefined) {
        const quantity = positiveInteger(body.quantity);
        if (!quantity || quantity < donation.quantity - donation.remainingQuantity) {
          return errorResponse(409, "QUANTITY_BELOW_ALLOCATED", "Quantity cannot be below allocated quantity.");
        }
        names["#quantity"] = "quantity"; names["#remaining"] = "remainingQuantity";
        values[":quantity"] = quantity;
        values[":remaining"] = quantity - (donation.quantity - donation.remainingQuantity);
        values[":expectedQuantity"] = donation.quantity;
        values[":expectedRemaining"] = donation.remainingQuantity;
        expressions.push("#quantity = :quantity", "#remaining = :remaining");
      }
      for (const [field, max] of [["category", 50], ["preparedAt", 50], ["expiryAt", 50], ["safetyNotes", 1000]]) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "string" || body[field].length > max) {
          return errorResponse(400, "INVALID_DONATION", `${field} is invalid.`);
        }
        const value = body[field].trim();
        if (field === "expiryAt" && (Number.isNaN(new Date(value).getTime()) || new Date(value) <= new Date())) {
          return errorResponse(400, "INVALID_EXPIRY", "Expiry time must be in the future.");
        }
        if (field === "preparedAt" &&
          (Number.isNaN(new Date(value).getTime()) || new Date(value) > new Date())) {
          return errorResponse(400, "INVALID_PREPARATION_TIME", "Preparation time must not be in the future.");
        }
        const name = `#${field}`;
        const valueKey = `:${field}`;
        names[name] = field;
        values[valueKey] = value;
        expressions.push(`${name} = ${valueKey}`);
      }
      const preparedAt = new Date(body.preparedAt || donation.preparedAt);
      const expiryAt = new Date(body.expiryAt || donation.expiryAt);
      if (Number.isNaN(preparedAt.getTime()) || Number.isNaN(expiryAt.getTime()) || preparedAt >= expiryAt) {
        return errorResponse(400, "INVALID_DONATION_DATES", "Expiry time must be later than preparation time.");
      }
      expressions.push("updatedAt = :now");
      values[":now"] = now();
      if (expressions.length === 1) return errorResponse(400, "NO_CHANGES", "No editable fields were supplied.");
      const conditions = ["#status = :available"];
      if (body.quantity !== undefined) {
        conditions.push("#quantity = :expectedQuantity", "#remaining = :expectedRemaining");
      }
      let updated;
      try {
        updated = await database.send(new UpdateCommand({
          TableName: tables.donations,
          Key: { donationId },
          UpdateExpression: `SET ${expressions.join(", ")}`,
          ConditionExpression: conditions.join(" AND "),
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW"
        }));
      } catch (caught) {
        if (caught?.name === "ConditionalCheckFailedException") {
          return errorResponse(409, "DONATION_CHANGED", "The donation changed; refresh before editing.");
        }
        throw caught;
      }
      return response(200, { success: true, data: updated.Attributes });
    }

    if (method === "GET" && path === "/donations/mine") {
      const permission = authorizeRole(user, "DONOR");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.donations, "DonorIndex", "donorId", userId);
      return response(200, { success: true, data: result.Items || [] });
    }

    if (method === "POST" && path === "/ngo-requests") {
      const permission = authorizeRole(user, "NGO");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const body = safeJson(event);
      if (!body) return errorResponse(400, "INVALID_JSON", "Request body must contain valid JSON.");
      const donationId = text(body.donationId, 100);
      const quantity = positiveInteger(body.quantity);
      if (!donationId || !quantity) return errorResponse(400, "INVALID_REQUEST", "Donation and quantity are required.");
      const donationResult = await database.send(new GetCommand({
        TableName: tables.donations,
        Key: { donationId }
      }));
      const donation = donationResult.Item;
      if (!donation || donation.status !== "AVAILABLE") {
        return errorResponse(404, "DONATION_NOT_AVAILABLE", "Donation is not available.");
      }
      if (quantity > donation.remainingQuantity) {
        return errorResponse(409, "QUANTITY_NOT_AVAILABLE", "Requested quantity exceeds remaining quantity.");
      }
      const requests = await sendByIndex(database, tables.requests, "NgoIndex", "ngoId", userId);
      if ((requests.Items || []).some((item) =>
        item.donationId === donationId && ["PENDING", "APPROVED"].includes(item.status)
      )) {
        return errorResponse(409, "DUPLICATE_REQUEST", "An active request already exists for this donation.");
      }
      const request = {
        requestId: `${userId}#${donationId}`,
        donationId,
        ngoId: userId,
        ngoName: user.fullName,
        foodName: donation.name,
        location: donation.location,
        quantity,
        beneficiaries: positiveInteger(body.beneficiaries) || null,
        message: text(body.message, 1000) || null,
        status: "PENDING",
        createdAt: now(),
        updatedAt: now()
      };
      try {
        await database.send(new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: tables.donations,
                Key: { donationId },
                UpdateExpression: "SET remainingQuantity = remainingQuantity - :quantity, updatedAt = :now",
                ConditionExpression: "#status = :available AND remainingQuantity >= :quantity AND expiryAt > :now",
                ExpressionAttributeNames: { "#status": "status" },
                ExpressionAttributeValues: {
                  ":quantity": quantity,
                  ":now": now(),
                  ":available": "AVAILABLE"
                }
              }
            },
            {
              Put: {
                TableName: tables.requests,
                Item: request,
                ConditionExpression: "attribute_not_exists(requestId)"
              }
            },
            notificationWrite(tables, {
              recipientId: "COORDINATOR",
              category: "ngo-request",
              title: "New NGO request",
              message: `${request.ngoName} requested ${quantity} units of ${request.foodName}.`,
              targetPage: "NGO Requests"
            }),
            notificationWrite(tables, {
              recipientId: donation.donorId,
              category: "ngo-request",
              title: "Donation request received",
              message: `${request.ngoName} requested ${quantity} units of your ${request.foodName}.`,
              targetPage: "Pickup Status"
            })
          ]
        }));
      } catch (caught) {
        if (["TransactionCanceledException", "ConditionalCheckFailedException"].includes(caught?.name)) {
          return errorResponse(409, "REQUEST_CONFLICT", "The donation quantity changed or this NGO already requested this donation.");
        }
        throw caught;
      }
      return response(201, { success: true, data: request });
    }

    if (method === "GET" && path === "/ngo-requests/mine") {
      const permission = authorizeRole(user, "NGO");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.requests, "NgoIndex", "ngoId", userId);
      return response(200, { success: true, data: result.Items || [] });
    }

    if (method === "GET" && path === "/ngo-requests") {
      const permission = authorizeCoordinator(user);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await database.send(new ScanCommand({ TableName: tables.requests }));
      return response(200, { success: true, data: result.Items || [] });
    }

    if ((method === "POST" || method === "PATCH") && path === "/ngo-requests/{requestId}/decision") {
      const permission = authorizeCoordinator(user);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const requestId = event.pathParameters?.requestId;
      const requestResult = await database.send(new GetCommand({
        TableName: tables.requests,
        Key: { requestId }
      }));
      const request = requestResult.Item;
      if (!request) return errorResponse(404, "REQUEST_NOT_FOUND", "Request does not exist.");
      if (request.status !== "PENDING") return errorResponse(409, "REQUEST_ALREADY_DECIDED", "Request has already been decided.");
      const body = safeJson(event);
      const decision = body?.status?.toUpperCase();
      if (!["APPROVED", "REJECTED"].includes(decision)) {
        return errorResponse(400, "INVALID_DECISION", "Status must be APPROVED or REJECTED.");
      }
      const donationResult = await database.send(new GetCommand({
        TableName: tables.donations,
        Key: { donationId: request.donationId }
      }));
      const donation = donationResult.Item;
      if (!donation) return errorResponse(404, "DONATION_NOT_FOUND", "Donation no longer exists.");
      const nowValue = now();
      const transaction = [
        {
          Update: {
            TableName: tables.requests,
            Key: { requestId },
            UpdateExpression: "SET #status = :status, decidedAt = :now, decidedBy = :coordinator, updatedAt = :now",
            ConditionExpression: "#status = :pending",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: {
              ":status": decision,
              ":pending": "PENDING",
              ":now": nowValue,
              ":coordinator": userId
            }
          }
        }
      ];
      if (decision === "REJECTED") {
        transaction.push({
          Update: {
            TableName: tables.donations,
            Key: { donationId: request.donationId },
            UpdateExpression: "SET remainingQuantity = remainingQuantity + :quantity, updatedAt = :now",
            ConditionExpression: "attribute_exists(donationId)",
            ExpressionAttributeValues: { ":quantity": request.quantity, ":now": nowValue }
          }
        });
      }
      transaction.push(notificationWrite(tables, {
        recipientId: request.ngoId,
        category: "approval",
        title: `NGO request ${decision.toLowerCase()}`,
        message: `Your request for ${request.quantity} units of ${request.foodName} was ${decision.toLowerCase()}.`,
        targetPage: "Requests"
      }));
      transaction.push(notificationWrite(tables, {
        recipientId: donation.donorId,
        category: "approval",
        title: `Donation request ${decision.toLowerCase()}`,
        message: `${request.ngoName}'s request for ${request.quantity} units was ${decision.toLowerCase()}.`,
        targetPage: "Pickup Status"
      }));
      try {
        await database.send(new TransactWriteCommand({ TransactItems: transaction }));
      } catch (caught) {
        if (["TransactionCanceledException", "ConditionalCheckFailedException"].includes(caught?.name)) {
          return errorResponse(409, "REQUEST_ALREADY_DECIDED", "Request was changed by another operation.");
        }
        throw caught;
      }
      return response(200, { success: true, data: { ...request, status: decision } });
    }

    if (method === "POST" && path === "/assignments") {
      const permission = authorizeCoordinator(user);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const body = safeJson(event);
      const requestId = text(body?.requestId, 100);
      const volunteerId = text(body?.volunteerId, 100);
      if (!requestId || !volunteerId) return errorResponse(400, "INVALID_ASSIGNMENT", "Request and volunteer are required.");
      const requestResult = await database.send(new GetCommand({ TableName: tables.requests, Key: { requestId } }));
      const request = requestResult.Item;
      if (!request || request.status !== "APPROVED") return errorResponse(409, "REQUEST_NOT_APPROVED", "Only approved requests can be assigned.");
      const volunteer = await getUser(database, usersTable, volunteerId);
      const volunteerPermission = authorizeRole(volunteer, "VOLUNTEER");
      if (!volunteerPermission.allowed) return errorResponse(403, "VOLUNTEER_NOT_APPROVED", "Volunteer account is not approved.");
      const donationResult = await database.send(new GetCommand({
        TableName: tables.donations,
        Key: { donationId: request.donationId }
      }));
      const donation = donationResult.Item;
      if (!donation) return errorResponse(404, "DONATION_NOT_FOUND", "Donation no longer exists.");
      const ngo = await getUser(database, usersTable, request.ngoId);
      const assignment = {
        assignmentId: requestId,
        requestId,
        donationId: request.donationId,
        ngoId: request.ngoId,
        ngoName: ngo?.fullName || request.ngoName,
        volunteerId,
        volunteerName: volunteer.fullName,
        foodName: request.foodName,
        donorId: donation.donorId,
        donorName: donation.donorName,
        quantity: request.quantity,
        pickupLocation: donation.location,
        deliveryLocation: ngo?.serviceArea || ngo?.address || "",
        status: "ASSIGNED",
        createdAt: now(),
        updatedAt: now()
      };
      const initialTrackingEvent = {
        eventId: uuid(),
        assignmentId: assignment.assignmentId,
        volunteerId,
        status: "ASSIGNED",
        notes: null,
        createdAt: assignment.createdAt
      };
      try {
        await database.send(new TransactWriteCommand({
          TransactItems: [
            {
              ConditionCheck: {
                TableName: tables.requests,
                Key: { requestId },
                ConditionExpression: "#status = :approved",
                ExpressionAttributeNames: { "#status": "status" },
                ExpressionAttributeValues: { ":approved": "APPROVED" }
              }
            },
            {
              Put: {
                TableName: tables.assignments,
                Item: assignment,
                ConditionExpression: "attribute_not_exists(assignmentId)"
              }
            },
            {
              Update: {
                TableName: usersTable,
                Key: { userId: volunteerId },
                UpdateExpression: "SET activeAssignmentId = :assignmentId",
                ConditionExpression: "attribute_not_exists(activeAssignmentId)",
                ExpressionAttributeValues: { ":assignmentId": assignment.assignmentId }
              }
            },
            { Put: { TableName: tables.events, Item: initialTrackingEvent } },
            notificationWrite(tables, {
              recipientId: volunteerId,
              category: "volunteer",
              title: "New pickup assignment",
              message: `You have been assigned a pickup for ${request.quantity} units of ${request.foodName}.`,
              targetPage: "Assignments"
            }),
            notificationWrite(tables, {
              recipientId: request.ngoId,
              category: "pickup",
              title: "Volunteer assigned",
              message: `${volunteer.fullName} was assigned to your food request.`,
              targetPage: "Requests"
            }),
            notificationWrite(tables, {
              recipientId: donation.donorId,
              category: "pickup",
              title: "Volunteer assigned to your donation",
              message: `${volunteer.fullName} will collect your donation for ${request.ngoName}.`,
              targetPage: "Pickup Status"
            })
          ]
        }));
      } catch (caught) {
        if (["TransactionCanceledException", "ConditionalCheckFailedException"].includes(caught?.name)) {
          return errorResponse(409, "VOLUNTEER_OR_REQUEST_BUSY", "The request or volunteer is already assigned.");
        }
        throw caught;
      }
      return response(201, { success: true, data: assignment });
    }

    if (method === "GET" && path === "/assignments/mine") {
      const permission = authorizeRole(user, "VOLUNTEER");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.assignments, "VolunteerIndex", "volunteerId", userId);
      return response(200, { success: true, data: await withTimeline(database, tables, result.Items || []) });
    }

    if (method === "GET" && path === "/assignments/ngo") {
      const permission = authorizeRole(user, "NGO");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.assignments, "NgoIndex", "ngoId", userId);
      return response(200, { success: true, data: await withTimeline(database, tables, result.Items || []) });
    }

    if (method === "GET" && path === "/assignments/donor") {
      const permission = authorizeRole(user, "DONOR");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.assignments, "DonorIndex", "donorId", userId);
      return response(200, { success: true, data: await withTimeline(database, tables, result.Items || []) });
    }

    if ((method === "POST" || method === "PATCH") && path === "/assignments/{assignmentId}/status") {
      const permission = authorizeRole(user, "VOLUNTEER");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const assignmentId = event.pathParameters?.assignmentId;
      const result = await database.send(new GetCommand({ TableName: tables.assignments, Key: { assignmentId } }));
      const assignment = result.Item;
      if (!assignment) return errorResponse(404, "ASSIGNMENT_NOT_FOUND", "Assignment does not exist.");
      if (assignment.volunteerId !== userId) return errorResponse(403, "FORBIDDEN", "This assignment belongs to another volunteer.");
      const body = safeJson(event);
      const status = body?.status?.toUpperCase();
      const transitions = {
        ASSIGNED: ["ACCEPTED"],
        ACCEPTED: ["PICKED_UP"],
        PICKED_UP: ["IN_TRANSIT"],
        IN_TRANSIT: ["DELIVERED", "DELAYED", "UNSUCCESSFUL"],
        DELAYED: ["IN_TRANSIT", "UNSUCCESSFUL"]
      };
      if (!Object.values(transitions).flat().includes(status)) {
        return errorResponse(400, "INVALID_STATUS", "Tracking status is invalid.");
      }
      if (!transitions[assignment.status]?.includes(status)) {
        return errorResponse(409, "INVALID_STATUS_TRANSITION", `Cannot transition from ${assignment.status} to ${status}.`);
      }
      const nowValue = now();
      const eventItem = {
        eventId: uuid(),
        assignmentId,
        volunteerId: userId,
        status,
        notes: text(body.notes, 1000),
        createdAt: nowValue
      };
      const terminal = ["DELIVERED", "UNSUCCESSFUL"].includes(status);
      const transaction = [
        {
          Update: {
            TableName: tables.assignments,
            Key: { assignmentId },
            UpdateExpression: "SET #status = :status, updatedAt = :now",
            ConditionExpression: "#status = :previous",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: {
              ":status": status, ":previous": assignment.status, ":now": nowValue
            }
          }
        },
        { Put: { TableName: tables.events, Item: eventItem } }
      ];
      if (terminal) {
        transaction.push({
          Update: {
            TableName: usersTable,
            Key: { userId },
            UpdateExpression: "REMOVE activeAssignmentId",
            ConditionExpression: "activeAssignmentId = :assignmentId",
            ExpressionAttributeValues: { ":assignmentId": assignmentId }
          }
        });
      }
      const recipients = new Set([assignment.ngoId, assignment.donorId]);
      transaction.push(notificationWrite(tables, {
        recipientId: "COORDINATOR",
        category: status === "DELIVERED" ? "delivery" : "pickup",
        title: `Volunteer update: ${status.toLowerCase().replaceAll("_", " ")}`,
        message: `${assignment.volunteerName} updated assignment ${assignment.assignmentId} to ${status.toLowerCase().replaceAll("_", " ")}.`,
        targetPage: "Food Tracking"
      }));
      for (const recipientId of recipients) {
        transaction.push(notificationWrite(tables, {
          recipientId,
          category: status === "DELIVERED" ? "delivery" : "pickup",
          title: status === "DELIVERED" ? "Food delivery completed" : "Pickup update",
          message: `${assignment.foodName} is now ${status.toLowerCase().replaceAll("_", " ")}.`,
          targetPage: recipientId === assignment.ngoId ? "Deliveries" : "Pickup Status"
        }));
      }
      try {
        await database.send(new TransactWriteCommand({ TransactItems: transaction }));
      } catch (caught) {
        if (["TransactionCanceledException", "ConditionalCheckFailedException"].includes(caught?.name)) {
          return errorResponse(409, "STATUS_CONFLICT", "Assignment status changed; refresh and try again.");
        }
        throw caught;
      }
      return response(200, { success: true, data: { ...assignment, status, updatedAt: nowValue } });
    }

    if (method === "GET" && path === "/tracking") {
      const permission = authorizeRole(user, "COORDINATOR");
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const assignments = await database.send(new ScanCommand({ TableName: tables.assignments }));
      const timelines = await withTimeline(database, tables, assignments.Items || []);
      return response(200, { success: true, data: timelines });
    }

    if (method === "GET" && path === "/notifications") {
      const permission = authorizeRole(user, user.role);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const result = await sendByIndex(database, tables.notifications, "RecipientIndex", "recipientId",
        user.role === "COORDINATOR" ? "COORDINATOR" : userId
      );
      return response(200, { success: true, data: result.Items || [] });
    }

    if ((method === "POST" || method === "PATCH") && path === "/notifications/{notificationId}/read") {
      const permission = authorizeRole(user, user.role);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const notificationId = event.pathParameters?.notificationId;
      const result = await database.send(new GetCommand({
        TableName: tables.notifications,
        Key: { notificationId }
      }));
      if (!result.Item) return errorResponse(404, "NOTIFICATION_NOT_FOUND", "Notification does not exist.");
      const recipient = user.role === "COORDINATOR" ? "COORDINATOR" : userId;
      if (result.Item.recipientId !== recipient) return errorResponse(403, "FORBIDDEN", "This notification belongs to another recipient.");
      await database.send(new UpdateCommand({
        TableName: tables.notifications,
        Key: { notificationId },
        UpdateExpression: "SET #read = :read, updatedAt = :now",
        ExpressionAttributeNames: { "#read": "read" },
        ExpressionAttributeValues: { ":read": true, ":now": now() }
      }));
      return response(200, { success: true, data: { notificationId, read: true } });
    }

    if (method === "POST" && path === "/notifications/read-all") {
      const permission = authorizeRole(user, user.role);
      if (!permission.allowed) return errorResponse(permission.statusCode, permission.code, permission.message);
      const recipient = user.role === "COORDINATOR" ? "COORDINATOR" : userId;
      const result = await sendByIndex(database, tables.notifications, "RecipientIndex", "recipientId", recipient);
      await Promise.all((result.Items || []).map((item) =>
        database.send(new UpdateCommand({
          TableName: tables.notifications,
          Key: { notificationId: item.notificationId },
          UpdateExpression: "SET #read = :read, updatedAt = :now",
          ExpressionAttributeNames: { "#read": "read" },
          ExpressionAttributeValues: { ":read": true, ":now": now() }
        }))
      ));
      return response(200, { success: true, data: { count: (result.Items || []).length } });
    }

    return errorResponse(404, "NOT_FOUND", "API endpoint not found.");
  };
