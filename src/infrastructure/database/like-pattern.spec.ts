import { escapeLikePattern, startsWithPattern } from './like-pattern';

describe('escapeLikePattern', () => {
  it('keeps a value without wildcard', () => {
    expect(escapeLikePattern('alice')).toBe('alice');
  });

  it('escapes the wildcards and the escape character', () => {
    expect(escapeLikePattern('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });
});

describe('startsWithPattern', () => {
  it('matches the values starting with the prefix', () => {
    expect(startsWithPattern('ali_')).toBe('ali\\_%');
  });

  it('matches every value without prefix', () => {
    expect(startsWithPattern(null)).toBe('%');
  });
});
