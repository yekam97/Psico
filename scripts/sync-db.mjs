// Aplica prisma/schema.prisma a la base de datos al publicar en producción.
// `db push` sin --accept-data-loss se detiene si un cambio borraría datos: en
// ese caso la publicación falla y sigue activa la versión anterior.
import { execSync } from "node:child_process";

// Si Vercel no expone VERCEL_ENV, se reconoce producción por la rama principal.
const production = process.env.VERCEL_ENV
    ? process.env.VERCEL_ENV === "production"
    : !!process.env.VERCEL && process.env.VERCEL_GIT_COMMIT_REF === "main";

if (production) {
    execSync("prisma db push --skip-generate", { stdio: "inherit" });
} else {
    console.log("sync-db: solo se ejecuta al publicar en producción.");
}
