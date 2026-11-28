import {
  AccountDirectory,
  AccountSummary,
} from 'src/playlist/application/ports/account-directory';

// Test double for use-case specs: no database involved
export class InMemoryAccountDirectory implements AccountDirectory {
  public readonly accounts = new Map<string, AccountSummary>();
  // Accounts whose email is not verified yet: findById still finds them
  private readonly inactiveIds = new Set<string>();

  add(account: AccountSummary): void {
    this.accounts.set(account.id, account);
  }

  addInactive(account: AccountSummary): void {
    this.add(account);
    this.inactiveIds.add(account.id);
  }

  findById(id: string): Promise<AccountSummary | null> {
    return Promise.resolve(this.accounts.get(id) ?? null);
  }

  findByIds(ids: string[]): Promise<AccountSummary[]> {
    const foundAccounts: AccountSummary[] = [];
    for (const id of ids) {
      const account = this.accounts.get(id);
      if (account) {
        foundAccounts.push(account);
      }
    }
    return Promise.resolve(foundAccounts);
  }

  // Same matching as the ILIKE of the database: case-insensitive, sorted by username
  findActiveByUsernamePrefix(prefix: string | null): Promise<AccountSummary[]> {
    const lowerPrefix = (prefix ?? '').toLowerCase();
    const found: AccountSummary[] = [];
    for (const account of this.accounts.values()) {
      const isActive = !this.inactiveIds.has(account.id);
      const hasPrefix = account.username.toLowerCase().startsWith(lowerPrefix);
      if (isActive && hasPrefix) {
        found.push(account);
      }
    }
    found.sort((first, second) =>
      first.username.localeCompare(second.username),
    );
    return Promise.resolve(found);
  }
}
