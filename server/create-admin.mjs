import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { db } from "./database.mjs";
import { supabaseAdmin } from "./supabase.mjs";

function ask(prompt) {
  const readline = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => readline.question(prompt, (answer) => {
    readline.close();
    resolve(answer.trim());
  }));
}

function askSecret(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Run this command from an interactive terminal to protect password input.");
  }
  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    const handleData = (chunk) => {
      const character = chunk.toString();
      if (character === "\u0003") {
        stdin.off("data", handleData);
        stdin.setRawMode(false);
        reject(new Error("Cancelled."));
        return;
      }
      if (character === "\r" || character === "\n") {
        stdin.off("data", handleData);
        stdin.setRawMode(false);
        stdout.write("\n");
        resolve(value);
        return;
      }
      if (character === "\u007f" || character === "\b") {
        value = value.slice(0, -1);
        return;
      }
      if (character >= " ") value += character;
    };
    stdin.on("data", handleData);
  });
}

try {
  await db.connect();
  const ministerCount = (await db.prepare("SELECT COUNT(*) AS count FROM administrative_users WHERE role = 'ministre' AND status = 'active'").get()).count;
  if (ministerCount > 0) throw new Error("An active minister account already exists. Use the role-management page instead.");

  const nom = await ask("Nom : ");
  const postnom = await ask("Postnom : ");
  const prenom = await ask("Prénom : ");
  const telephone = await ask("Téléphone : ");
  const email = (await ask("Adresse e-mail : ")).toLowerCase();
  const password = await askSecret("Mot de passe (12 caractères minimum) : ");
  const confirmation = await askSecret("Confirmer le mot de passe : ");
  if (password.length < 12) throw new Error("Password must contain at least 12 characters.");
  if (password !== confirmation) throw new Error("Passwords do not match.");
  if (!nom || !postnom || !prenom || !telephone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Provide valid names, a phone number and a valid email address.");
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nom, postnom, prenom, telephone },
  });
  if (error) throw new Error(`Supabase Auth could not create the administrator: ${error.message}`);
  if (!data.user) throw new Error("Supabase Auth did not return the created administrator.");

  const profile = await db.prepare("SELECT id FROM administrative_users WHERE auth_user_id = ?").get(data.user.id);
  if (!profile) {
    const cleanup = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (cleanup.error) console.error("Could not remove an Auth user with no profile", cleanup.error.message);
    throw new Error("The Supabase Auth profile trigger did not create an administrative profile.");
  }

  const createMinister = db.transaction(async () => {
    const update = await db.prepare(`
      UPDATE administrative_users
      SET role = 'ministre', status = 'active', approved_at = now(), updated_at = now()
      WHERE id = ?
    `).run(profile.id);
    if (update.changes !== 1) throw new Error("Could not activate the administrator profile.");
    await db.prepare(`
      INSERT INTO audit_events (id, actor_id, action, entity, entity_id, metadata_json)
      VALUES (?, ?, 'bootstrap.created', 'administrative_user', ?, '{}')
    `).run(randomUUID(), profile.id, profile.id);
  });
  try {
    await createMinister();
  } catch (error) {
    const cleanup = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (cleanup.error) console.error("Could not remove an incomplete administrator account", cleanup.error.message);
    throw error;
  }
  stdout.write(`Created the first active minister account for ${email}.\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Administrator creation failed.");
  process.exitCode = 1;
} finally {
  await db.close();
}
