export type TenantOwnerReplace = {
  tenantId: string;
  ownerName: string;
  ownerEmail: string;
  existingUserId: string | null;
  newUser: { id: string; passwordHash: string; createdAt: string } | null;
};
export interface TenantOwnerRepository {
  replaceOwner(input: TenantOwnerReplace): Promise<void>;
}
