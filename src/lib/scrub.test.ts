import { describe, expect, it } from "vitest";
import { scrubBreadcrumb, scrubEvent, stripFragment } from "./scrub";

const invite = "https://app.example/invite/abc#token=secret123";

describe("stripFragment", () => {
  it("drops everything after #, where the invite token travels", () => {
    expect(stripFragment(invite)).toBe("https://app.example/invite/abc");
  });
  it("leaves a URL without a fragment alone, and passes undefined through", () => {
    expect(stripFragment("/w/1?x=2")).toBe("/w/1?x=2");
    expect(stripFragment(undefined)).toBeUndefined();
  });
});

describe("scrubEvent", () => {
  it("removes email, IP, request body and the URL fragment", () => {
    const event = scrubEvent({
      user: { id: "u1", email: "a@b.c", ip_address: "1.2.3.4" },
      request: { url: invite, data: "{}" },
    });
    expect(event.user).toEqual({ id: "u1" });
    expect(event.request).toEqual({ url: "https://app.example/invite/abc" });
    expect(JSON.stringify(event)).not.toContain("secret123");
  });
});

describe("scrubBreadcrumb", () => {
  it("strips fragments from navigation and request breadcrumbs", () => {
    const nav = scrubBreadcrumb({ category: "navigation", data: { from: "/", to: "/invite/abc#token=secret123" } });
    const xhr = scrubBreadcrumb({ category: "fetch", data: { url: invite } });
    expect(JSON.stringify([nav, xhr])).not.toContain("secret123");
  });
});
