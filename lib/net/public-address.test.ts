import { describe, expect, it } from "vitest";

import { isPublicAddress } from "@/lib/net/public-address";

describe("isPublicAddress", () => {
  it("allows public addresses", () => {
    for (const address of ["17.253.144.10", "8.8.8.8", "2a00:1450:4001:80b::200e"]) {
      expect(isPublicAddress(address), address).toBe(true);
    }
  });

  it("blocks loopback, private, link-local, metadata and reserved ranges", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "255.255.255.255",
      "::1",
      "::",
      "fd00::1",
      "fe80::1",
      "192.88.99.1",
      "100::1",
      "2001:0:4136:e378::1",
      "2002:7f00:1::1",
      "2002:c0a8:101::1",
      "64:ff9b:1::a00:1",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it("looks inside IPv4-mapped and NAT64 addresses", () => {
    expect(isPublicAddress("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicAddress("::ffff:7f00:1")).toBe(false);
    expect(isPublicAddress("64:ff9b::a9fe:a9fe")).toBe(false);
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true);
  });

  it("rejects anything that isn't an IP", () => {
    expect(isPublicAddress("localhost")).toBe(false);
    expect(isPublicAddress("")).toBe(false);
  });
});
