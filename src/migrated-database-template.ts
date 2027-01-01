import { inject } from "vitest";

let decodedMigratedImage: Uint8Array | undefined;
const decodeMigratedImage = (): Uint8Array => {
  const decoded = decodedMigratedImage ?? Buffer.from(inject("migratedDatabaseImages").all, "base64");
  decodedMigratedImage = decoded;
  return decoded;
};
export const migratedDatabaseImage = (): Uint8Array => decodeMigratedImage();

export const migratedDatabaseImageBefore = (
  migrationName: "0012_tenant_user_auth.sql" | "0013_tenant_roles_audit.sql" | "0040_law_locator_branch_article.sql",
): Uint8Array => {
  const images = inject("migratedDatabaseImages");
  const encoded =
    migrationName === "0012_tenant_user_auth.sql"
      ? images.beforeMigration0012
      : migrationName === "0013_tenant_roles_audit.sql"
        ? images.beforeMigration0013
        : images.beforeMigration0040;
  return Buffer.from(encoded, "base64");
};

export const migratedTemplate = () => ({ image: migratedDatabaseImage(), passwordHash: inject("passwordHash") });
