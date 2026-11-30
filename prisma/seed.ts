import { PrismaClient, MembershipRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const demoUser = await prisma.user.upsert({
    where: { email: "demo@example.com" },
    update: { name: "Demo User" },
    create: {
      email: "demo@example.com",
      name: "Demo User",
    },
  });

  const existingWorkspace = await prisma.workspace.findFirst({
    where: {
      name: "Demo Workspace",
      memberships: {
        some: {
          userId: demoUser.id,
        },
      },
    },
  });

  if (!existingWorkspace) {
    await prisma.workspace.create({
      data: {
        name: "Demo Workspace",
        icon: "📝",
        memberships: {
          create: {
            userId: demoUser.id,
            role: MembershipRole.owner,
          },
        },
      },
    });
  }

  console.log("Seeded demo user and workspace:", demoUser.email);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
