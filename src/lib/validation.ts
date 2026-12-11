import { z } from "zod";

export const locationSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Standortnamen eingeben.").max(120),
  code: z.string().trim().max(40).optional(),
});

export const productSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Produktnamen eingeben.").max(180),
  manufacturer: z.string().trim().max(180).optional(),
  description: z.string().trim().max(4000).optional(),
  unit: z.string().trim().min(1, "Bitte eine Einheit angeben.").max(24),
});

export const stockSchema = z.object({
  location_id: z.string().uuid("Bitte einen Standort auswählen."),
  product_id: z.string().uuid("Bitte ein Produkt auswählen."),
  batch_number: z.string().trim().min(1, "Die Chargennummer ist erforderlich.").max(120),
  quantity: z.coerce.number().positive("Die Menge muss größer als null sein.")
    .refine((value) => Number.isFinite(value) && Number(value.toFixed(3)) === value,
      "Maximal drei Nachkommastellen sind erlaubt."),
  expiry_date: z.string().optional(),
});

export const stockEntrySchema = stockSchema.omit({ product_id: true });

export const quantitySchema = z.coerce.number().positive()
  .refine((value) => Number.isFinite(value) && Number(value.toFixed(3)) === value,
    "Maximal drei Nachkommastellen sind erlaubt.");