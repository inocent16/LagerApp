import { describe, expect, it } from "vitest";
import { locationSchema, productSchema, quantitySchema, stockEntrySchema, stockSchema } from "./validation";

const uuidA = "2c4e6f80-1234-4abc-8def-0123456789ab";
const uuidB = "3d5f7a91-2345-4bcd-9ef0-123456789abc";

describe("LagerApp validation", () => {
  it("accepts a flat location with an optional code", () => {
    expect(locationSchema.safeParse({ name: "Halle A", code: "HA-01" }).success).toBe(true);
    expect(locationSchema.safeParse({ name: "  " }).success).toBe(false);
  });

  it("requires a product name and unit", () => {
    expect(productSchema.safeParse({ name: "Handschuhe", unit: "Packung" }).success).toBe(true);
    expect(productSchema.safeParse({ name: "Handschuhe", unit: "" }).success).toBe(false);
  });

  it("requires a batch number and accepts an optional expiry date", () => {
    expect(stockSchema.safeParse({
      location_id: uuidA, product_id: uuidB, batch_number: "LOT-2026-01",
      quantity: "1.125",
    }).success).toBe(true);
    expect(stockSchema.safeParse({
      location_id: uuidA, product_id: uuidB, batch_number: "",
      quantity: "1",
    }).success).toBe(false);
  });

  it("validates stock-entry fields independently of the product selection", () => {
    expect(stockEntrySchema.safeParse({ location_id: uuidA, batch_number: "LOT-1", quantity: "2.5" }).success).toBe(true);
    expect(stockEntrySchema.safeParse({ location_id: uuidA, batch_number: "", quantity: "2.5" }).success).toBe(false);
  });

  it("limits quantities to three decimal places and positive values", () => {
    expect(quantitySchema.safeParse("0.001").success).toBe(true);
    expect(quantitySchema.safeParse("1.234").success).toBe(true);
    expect(quantitySchema.safeParse("1.2345").success).toBe(false);
    expect(quantitySchema.safeParse("0").success).toBe(false);
    expect(quantitySchema.safeParse("-1").success).toBe(false);
  });
});
