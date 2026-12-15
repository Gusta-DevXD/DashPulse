import "dotenv/config";
import { definePrismaConfig } from "prisma/config";
import { defineConfig as ormConfig, postgres18, postgresDriver } from "@prisma/orm-postgres/config";

const orm = ormConfig({
  contract: {
    path: "./prisma/schema.prisma",
    requiredCapabilities: [...postgres18, ...postgresDriver],
  },
  db: {
    connection: process.env.DATABASE_URL!,
  },
});

export default definePrismaConfig({
  orm,
  skills: {
    agents: ["claude", "cursor", "agents", "devin"],
  },
});