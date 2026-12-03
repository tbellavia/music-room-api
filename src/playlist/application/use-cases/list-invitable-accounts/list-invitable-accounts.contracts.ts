export type ListInvitableAccountsInput = {
  playlistId: string;
  accountId: string;
  prefix: string | null;
};

export type InvitableAccount = {
  id: string;
  username: string;
  // Already invited, the answer is pending: inviting again gives 409
  isInvited: boolean;
  invitedId: string | undefined;
};

export type ListInvitableAccountsOutput = {
  accounts: InvitableAccount[];
};
