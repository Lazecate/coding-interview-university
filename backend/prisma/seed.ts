import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcrypt';

const adapter = new PrismaPg({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'utenon',
});

const prisma = new PrismaClient({
  adapter: adapter,
});

/**
 * 创建初始 admin 账号
 */
async function main() {
  const adminUsername = 'admin';
  const adminPassword = 'admin123';
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const existingAdmin = await prisma.user.findUnique({
    where: { username: adminUsername },
  });

  if (existingAdmin) {
    console.log('Admin user already exists');
    return;
  }

  const admin = await prisma.user.create({
    data: {
      username: adminUsername,
      password: hashedPassword,
      displayName: 'Administrator',
      role: 'admin',
      status: 'active',
    },
  });

  console.log('Admin user created:', {
    id: admin.id,
    username: admin.username,
    role: admin.role,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
