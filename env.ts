import { z } from "zod";

// VITE_-Variablen sind öffentlich und werden beim Build eingebettet.
// Geheimnisse gehören ausschließlich in serverseitige Umgebungsvariablen.
export default {
  client: {
    VITE_APP_NAME: z.string().min(1).default("LagerApp"),
  },
};
