import { AuthMethod } from 'src/identity/domain/auth-method.enum';

export type GetProfileInput = {
  accountId: string;
};

// Never the password, the verification code or the Google id
export type GetProfileOutput = {
  id: string;
  username: string;
  email: string;
  auth_method: AuthMethod;
};
