import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const email = process.env.SEED_FABMANAGER_EMAIL;
  const password = process.env.SEED_FABMANAGER_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_FABMANAGER_EMAIL et SEED_FABMANAGER_PASSWORD requis");
  }

  await prisma.member.upsert({
    where: { email },
    update: {},
    create: {
      email,
      displayName: "Fabmanager",
      passwordHash: await hashPassword(password),
      role: "fabmanager",
      status: "active",
    },
  });

  // Machines du fablab (noms à ajuster). Aucune n'est pilotée par le back-office.
  const machines = [
    { name: "Imprimante 3D Bambu Lab", kind: "printer3d" },
    { name: "Découpeuse laser Trotec Speedy 400", kind: "laser" },
  ] as const;
  for (const m of machines) {
    const exists = await prisma.machine.findFirst({ where: { name: m.name } });
    if (!exists) await prisma.machine.create({ data: m });
  }
}

main().finally(() => prisma.$disconnect());
