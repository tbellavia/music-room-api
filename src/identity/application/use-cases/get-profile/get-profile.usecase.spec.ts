import { InMemoryAccountRepository } from 'src/identity/infrastructure/persistence/in-memory-account.repository';
import { Account } from 'src/identity/domain/account.entity';
import { AuthMethod } from 'src/identity/domain/auth-method.enum';
import { AccountDeleted } from 'src/identity/domain/errors/account-deleted.error';
import { GetProfileUseCase } from './get-profile.usecase';

const LOCAL_ACCOUNT_ID = 'alice-id';
const GOOGLE_ACCOUNT_ID = 'bob-id';
const GOOGLE_ID = 'google-sub-of-bob';
const inOneHour = new Date(Date.now() + 60 * 60 * 1000);

describe('GetProfileUseCase', () => {
  let repository: InMemoryAccountRepository;
  let useCase: GetProfileUseCase;

  beforeEach(async () => {
    repository = new InMemoryAccountRepository();
    useCase = new GetProfileUseCase(repository);

    const localAccount = Account.local({
      id: LOCAL_ACCOUNT_ID,
      username: 'alice',
      email: 'alice@example.com',
      password: 'hashed-password',
      otp_code: '123456',
      otp_expiry: inOneHour,
      otp_sent_at: new Date(),
    });
    localAccount.is_active = true;
    await repository.save(localAccount);

    const googleAccount = Account.google({
      id: GOOGLE_ACCOUNT_ID,
      username: 'bob',
      email: 'bob@gmail.com',
      google_id: GOOGLE_ID,
    });
    await repository.save(googleAccount);
  });

  it('returns the profile of a local account', async () => {
    const result = await useCase.execute({ accountId: LOCAL_ACCOUNT_ID });

    expect(result).toEqual({
      id: LOCAL_ACCOUNT_ID,
      username: 'alice',
      email: 'alice@example.com',
      auth_method: AuthMethod.LOCAL,
    });
  });

  it('returns the profile of a Google account', async () => {
    const result = await useCase.execute({ accountId: GOOGLE_ACCOUNT_ID });

    expect(result).toEqual({
      id: GOOGLE_ACCOUNT_ID,
      username: 'bob',
      email: 'bob@gmail.com',
      auth_method: AuthMethod.GOOGLE,
    });
  });

  it('never exposes the password, the verification code nor the Google id', async () => {
    const localProfile = await useCase.execute({ accountId: LOCAL_ACCOUNT_ID });
    const googleProfile = await useCase.execute({
      accountId: GOOGLE_ACCOUNT_ID,
    });
    const json = JSON.stringify([localProfile, googleProfile]);

    expect(json).not.toContain('hashed-password');
    expect(json).not.toContain('123456');
    expect(json).not.toContain(GOOGLE_ID);
  });

  it('refuses a token whose account was deleted', async () => {
    await repository.delete(LOCAL_ACCOUNT_ID);

    await expect(
      useCase.execute({ accountId: LOCAL_ACCOUNT_ID }),
    ).rejects.toThrow(AccountDeleted);
  });
});
