
import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pool from "../config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Location of SQL migration files
const migrationsPath = path.resolve(__dirname, "../../migrations");

async function runMigrations() {
    const client = await pool.connect();

    try {
        // Create a table to track executed migrations
        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id SERIAL PRIMARY KEY,
                filename VARCHAR(255) UNIQUE NOT NULL,
                executed_at TIMESTAMPTZ DEFAULT NOW()
            );
        `);

        // Read all UP migration files
        const files = fs.readdirSync(migrationsPath)
            .filter(file => file.endsWith(".up.sql"))
            .sort();

        for (const file of files) {

            // Check whether migration has already run
            const result = await client.query(
                "SELECT filename FROM schema_migrations WHERE filename = $1",
                [file]
            );

            if (result.rows.length > 0) {
                console.log(`Already executed: ${file}`);
                continue;
            }

            console.log(`Running migration: ${file}`);

            const sql = fs.readFileSync(
                path.join(migrationsPath, file),
                "utf8"
            );

            // Execute each migration transactionally
            await client.query("BEGIN");

            try {
                await client.query(sql);

                await client.query(
                    "INSERT INTO schema_migrations (filename) VALUES ($1)",
                    [file]
                );

                await client.query("COMMIT");

                console.log(`Successfully executed: ${file}`);

            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            }
        }

        console.log("All migrations completed successfully!");

    } catch (error) {
        console.error("Migration failed:", error.message);
        process.exitCode = 1;

    } finally {
        client.release();
        await pool.end();
    }
}

runMigrations();
