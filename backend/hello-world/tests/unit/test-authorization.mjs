
import { expect } from "chai";

import {
  authorizeRole,
  authorizeCoordinator
} from "../../shared/authorization.mjs";

describe("Festive Food Rescue - Role Authorization", function () {

  it("allows an approved donor to access donor features", () => {
    const result = authorizeRole(
      { role: "DONOR", status: "APPROVED" },
      "DONOR"
    );

    expect(result.allowed).to.equal(true);
  });

  it("allows an approved NGO to access NGO features", () => {
    const result = authorizeRole(
      { role: "NGO", status: "APPROVED" },
      "NGO"
    );

    expect(result.allowed).to.equal(true);
  });

  it("blocks a pending NGO", () => {
    const result = authorizeRole(
      { role: "NGO", status: "PENDING" },
      "NGO"
    );

    expect(result.allowed).to.equal(false);
    expect(result.code).to.equal("APPROVAL_PENDING");
    expect(result.statusCode).to.equal(403);
  });

  it("blocks a rejected NGO", () => {
    const result = authorizeRole(
      { role: "NGO", status: "REJECTED" },
      "NGO"
    );

    expect(result.code).to.equal("ACCOUNT_REJECTED");
  });

  it("blocks a pending volunteer", () => {
    const result = authorizeRole(
      { role: "VOLUNTEER", status: "PENDING" },
      "VOLUNTEER"
    );

    expect(result.code).to.equal("APPROVAL_PENDING");
  });

  it("allows an approved volunteer", () => {
    const result = authorizeRole(
      { role: "VOLUNTEER", status: "APPROVED" },
      "VOLUNTEER"
    );

    expect(result.allowed).to.equal(true);
  });

  it("blocks a user attempting to access another role's features", () => {
    const result = authorizeRole(
      { role: "NGO", status: "APPROVED" },
      "DONOR"
    );

    expect(result.code).to.equal("ROLE_MISMATCH");
  });

  it("blocks unauthenticated users", () => {
    const result = authorizeRole(null, "DONOR");

    expect(result.statusCode).to.equal(401);
  });

  it("blocks Coordinator access for non-Coordinator users", () => {
    const result = authorizeCoordinator({
      role: "NGO",
      status: "APPROVED"
    });

    expect(result.allowed).to.equal(false);
  });

  it("allows an approved Coordinator", () => {
    const result = authorizeCoordinator({
      role: "COORDINATOR",
      status: "APPROVED"
    });

    expect(result.allowed).to.equal(true);
  });

});

