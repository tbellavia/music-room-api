import { Inject, Injectable } from '@nestjs/common';
import {
  ACCOUNT_REPOSITORY,
  AccountRepository,
} from '../../ports/account.repository';
import { AccountDeleted } from 'src/identity/domain/errors/account-deleted.error';
import { GetProfileInput, GetProfileOutput } from './get-profile.contracts';

@Injectable()
export class GetProfileUseCase {
  constructor(
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: AccountRepository,
  ) {}

  async execute(input: GetProfileInput): Promise<GetProfileOutput> {
    const account = await this.accountRepository.findById(input.accountId);
    if (!account) {
      throw new AccountDeleted();
    }

    return {
      id: account.id,
      username: account.username,
      email: account.email,
      auth_method: account.auth_method,
    };
  }
}
