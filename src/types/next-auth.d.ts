import "next-auth";
declare module "next-auth" { interface Session { isOwner: boolean; canManageOwners: boolean } }
