export type Organization = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type OrganizationMember = {
  userId: string;
  email: string;
  name: string;
  userActive: boolean;
  status: "ACTIVE" | "SUSPENDED";
  roleNames: string[];
  joinedAt: string;
};
