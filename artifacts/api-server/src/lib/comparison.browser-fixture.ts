// Disposable browser fixtures only; never imported by the application.
import { randomUUID, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "./objectStorage";
import { comparisonFile } from "./comparison-storage";
import { hashResetValue } from "./password-reset";

const [action, file] = process.argv.slice(2);
if (!file?.startsWith("/tmp/")) throw new Error("Use a private /tmp fixture file");
const storage = new ObjectStorageService();
try {
  if (action === "seed") {
    const bytes = await fs.readFile(new URL("../../../../attached_assets/image_1794065658788.png", import.meta.url));
    const prefix = `comparison-browser-${randomUUID()}`;
    const password = randomBytes(18).toString("hex");
    const accounts = ["admin", "tutor", "student", "other"].map(who => ({
      id: `${prefix}-${who}`, email: `${prefix}-${who}@example.invalid`,
      role: who === "other" ? "student" : who, name: `Teste ${who}`,
    }));
    const hash = await bcrypt.hash(password, 12);
    for (const a of accounts) await pool.query("INSERT INTO users(id,email,first_name,last_name,role,password_hash) VALUES($1,$2,'Teste',$3,$4,$5)", [a.id, a.email, a.name, a.role, hash]);
    const { rows: [course] } = await pool.query("INSERT INTO courses(title,published) VALUES($1,false) RETURNING id", [`${prefix} descartável`]);
    for (const a of accounts.filter(a => a.role === "student")) await pool.query("INSERT INTO enrollments(student_id,course_id) VALUES($1,$2)", [a.id, course.id]);
    const url = await storage.getObjectEntityUploadURL();
    const reportPath = storage.normalizeObjectEntityPath(url);
    if (!(await fetch(url, { method: "PUT", body: bytes, headers: { "Content-Type": "image/png" } })).ok) throw new Error("Fixture image upload failed");
    await pool.query("INSERT INTO journal_days(student_id,date,performance_image_url) VALUES($1,'2026-11-05',$2)", [accounts[2].id, reportPath]);
    // No shared reference is seeded on a real trading day.
    await fs.writeFile(file, JSON.stringify({ accounts, password, courseId: course.id, reportPath, referenceWeek: "2098-01-06", referenceDate: "2098-01-06", reportWeek: "2026-11-02", reportDate: "2026-11-05" }), { mode: 0o600, flag: "wx" });
  } else if (action === "cleanup") {
    const fixture = JSON.parse(await fs.readFile(file, "utf8"));
    if (!fixture.accounts.every((a: { id: string; email: string }) => a.id.startsWith("comparison-browser-") && a.email.endsWith("@example.invalid"))) throw new Error("Not disposable fixtures");
    const ids = fixture.accounts.map((a: { id: string }) => a.id);
    const { rows: paths } = await pool.query("SELECT chart_path AS path FROM comparison_days WHERE student_id=ANY($1) AND chart_path IS NOT NULL UNION SELECT object_path AS path FROM comparison_uploads WHERE owner_id=ANY($1)", [ids]);
    for (const row of paths) await comparisonFile(row.path).delete({ ignoreNotFound: true }).catch(() => {});
    const report = await storage.getObjectEntityFile(fixture.reportPath);
    await report.delete({ ignoreNotFound: true }).catch(() => {});
    await pool.query("DELETE FROM sessions WHERE sess->'user'->>'id'=ANY($1)", [ids]);
    await pool.query("DELETE FROM comparison_references WHERE updated_by=ANY($1)", [ids]);
    await pool.query("DELETE FROM courses WHERE id=$1 AND title LIKE 'comparison-browser-%'", [fixture.courseId]);
    const keys = fixture.accounts.flatMap((a: { email: string; id: string }) => [
      hashResetValue(`local-login:${a.email}`), hashResetValue(`comparison-upload:${a.id}`), hashResetValue(`comparison-ocr:${a.id}`),
    ]);
    await pool.query("DELETE FROM password_reset_limits WHERE key=ANY($1)", [keys]);
    await pool.query("DELETE FROM users WHERE id=ANY($1)", [ids]);
    await fs.unlink(file);
  } else throw new Error("Use seed or cleanup");
} finally { await pool.end(); }
