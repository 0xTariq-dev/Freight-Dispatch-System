import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { logger } from "./logger";

function generatePassword(): string {
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%";
  const all = upper + lower + digits + special;

  let pw =
    upper[Math.floor(Math.random() * upper.length)] +
    lower[Math.floor(Math.random() * lower.length)] +
    digits[Math.floor(Math.random() * digits.length)] +
    special[Math.floor(Math.random() * special.length)];

  for (let i = 0; i < 8; i++) {
    pw += all[Math.floor(Math.random() * all.length)];
  }

  return pw
    .split("")
    .sort(() => Math.random() - 0.5)
    .join("");
}

export async function seedAdmin(): Promise<void> {
  try {
    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.username, "admin"))
      .limit(1);

    if (!existing) {
      const password = generatePassword();
      const passwordHash = await bcrypt.hash(password, 12);

      await db.insert(usersTable).values({
        username: "admin",
        role: "admin",
        passwordHash,
        mustChangePassword: true,
      });

      logger.warn(
        `\n${"═".repeat(58)}\n` +
          `  ✅  تم إنشاء حساب المدير (Admin Account Created)\n` +
          `${"─".repeat(58)}\n` +
          `  Username : admin\n` +
          `  Password : ${password}\n` +
          `${"─".repeat(58)}\n` +
          `  يُرجى تغيير كلمة المرور بعد تسجيل الدخول الأول.\n` +
          `  Change this password immediately after first login.\n` +
          `${"═".repeat(58)}`,
      );
    }
  } catch (err) {
    logger.error(err, "seedAdmin failed");
  }
}
