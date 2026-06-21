import { JsonPortableDB } from "./dist/index.js";
import { existsSync, readFileSync } from "node:fs";

async function runDemo() {
  const dbPath = "./demo-db.json";
  
  // 1. Initialize DB
  console.log("🚀 Initializing JsonPortableDB...");
  const db = new JsonPortableDB({ path: dbPath, backup: true });
  await db.connect();

  const users = db.collection("users");

  // 2. Insert record
  console.log("📝 Inserting user with id: 1...");
  users.insert({ id: 1, name: "Damian Sire", role: "admin" });

  // 3. Upsert record
  console.log("🔄 Upserting user with id: 1 (patching role)...");
  await users.upsert(1, { role: "super-admin" });

  // 4. Force flush to disk
  console.log("💾 Flushing changes to disk...");
  await db.flush();
  await db.disconnect();

  // 5. Verify file content
  console.log("🔍 Verifying demo-db.json content...");
  if (existsSync(dbPath)) {
    const content = readFileSync(dbPath, "utf8");
    console.log("File content:", content);
    
    if (content.includes("super-admin")) {
      console.log("✅ Success! The database was persisted correctly.");
    } else {
      console.error("❌ Error: 'super-admin' not found in the JSON file.");
    }
  } else {
    console.error("❌ Error: demo-db.json was not created.");
  }
}

runDemo().catch(err => {
  console.error("💥 Demo failed:", err);
  process.exit(1);
});
