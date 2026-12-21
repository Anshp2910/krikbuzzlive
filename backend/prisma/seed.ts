import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role, MatchStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash('admin123', 10);
  const fanPasswordHash = await bcrypt.hash('fan123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {
      name: 'Krikbuzz Scorer',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
    create: {
      email: 'admin@krikbuzz.live',
      name: 'Krikbuzz Scorer',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
  });

  const fan = await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {
      name: 'Demo Fan',
      passwordHash: fanPasswordHash,
      role: Role.FAN,
    },
    create: {
      email: 'fan@krikbuzz.live',
      name: 'Demo Fan',
      passwordHash: fanPasswordHash,
      role: Role.FAN,
    },
  });

  const demoMatch = await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      status: MatchStatus.LIVE,
    },
    create: {
      id: 'demo',
      teamA: 'Mumbai Mavericks',
      teamB: 'Chennai Chargers',
      status: MatchStatus.LIVE,
      currentInnings: 1,
      currentSeq: 0,
      oversLimit: 20,
    },
  });

  console.log('Seed completed:', {
    admin: { id: admin.id, email: admin.email, role: admin.role },
    fan: { id: fan.id, email: fan.email, role: fan.role },
    match: {
      id: demoMatch.id,
      fixture: `${demoMatch.teamA} vs ${demoMatch.teamB}`,
      status: demoMatch.status,
    },
  });
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
