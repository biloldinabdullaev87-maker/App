import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateTon,
  isValidUsername,
  normalizeUsername,
  pickCandidates,
} from './candidates.ts';
import {
  extractFragmentTonPrice,
  parseFragment,
  tmeLooksFree,
} from './pages.ts';
import { runGemSearch, type FetchLike } from './search.ts';

test('isValidUsername enforces 5 to 8 lowercase Latin letters', () => {
  assert.equal(isValidUsername('belto'), true);
  assert.equal(isValidUsername('aaaaa'), true);
  assert.equal(isValidUsername('aurora'), true);
  assert.equal(isValidUsername('diamond'), true);
  assert.equal(isValidUsername('abcdefgh'), true);
  assert.equal(isValidUsername('bel1o'), false);
  assert.equal(isValidUsername('abcd'), false);
  assert.equal(isValidUsername('abcdefghi'), false);
  assert.equal(isValidUsername('bel_o'), false);
  assert.equal(normalizeUsername(' @BelTo '), 'belto');
});

test('estimateTon matches dictionary word, cvcvc, palindrome, and rare-letter penalties', () => {
  const wordEst = estimateTon('about');
  assert.equal(wordEst.isWord, true);
  assert.equal(wordEst.ton, 150);

  const sameEst = estimateTon('bbbbb');
  assert.equal(sameEst.ton, 80);

  const cvccvEst = estimateTon('belto');
  assert.equal(cvccvEst.isWord, false);
  assert.equal(cvccvEst.ton, 11); // cvccv

  const cleanCvcvc = estimateTon('bapok');
  assert.equal(cleanCvcvc.ton, 14); // cvcvc

  const palindrome = estimateTon('bapab');
  assert.equal(palindrome.ton, 20); // 14 (cvcvc) + 6 (palindrome)

  const rarePenalty = estimateTon('qaxez');
  assert.equal(rarePenalty.ton, 2); // 14 - 3*4 = 2
});

test('parseFragment and tmeLooksFree classify Fragment and extract TON bid', () => {
  assert.deepEqual(parseFragment(302, ''), {
    onFragment: false,
    label: 'Unavailable',
  });
  assert.deepEqual(
    parseFragment(
      200,
      '<span class="tm-section-header-status">On auction</span>',
    ),
    { onFragment: true, label: 'On auction' },
  );
  const withBid = parseFragment(
    200,
    '<span class="tm-section-header-status">On auction</span><div class="table-cell-value tm-value icon-before icon-ton">145</div>',
  );
  assert.equal(withBid.onFragment, true);
  assert.equal(withBid.priceTon, 145);
  assert.equal(
    extractFragmentTonPrice('<span class="icon-ton">1,250.5</span>'),
    1250.5,
  );
  assert.equal(tmeLooksFree('<html><div class="tgme_page_title">X</div></html>'), false);
  assert.equal(tmeLooksFree('<html><div>If you have Telegram...</div></html>'), true);
});

test('pickCandidates respects minTon and wordsOnly', () => {
  const wordsOnly = pickCandidates({
    count: 10,
    minTon: 40,
    wordsOnly: true,
    rand: () => 0.1,
  });
  assert.ok(wordsOnly.length > 0);
  assert.ok(wordsOnly.every((c) => c.isWord && c.ton >= 40));
});

test('runGemSearch stops at want=2 and skips knownUsernames', async () => {
  const mockFetch: FetchLike = async (url) => {
    if (url.includes('fragment.com')) {
      return { status: 302, ok: false, text: async () => '' };
    }
    return { status: 200, ok: true, text: async () => '<html>free</html>' };
  };

  const known = new Set<string>(['about']);
  const outcome = await runGemSearch({
    minTon: 10,
    wordsOnly: true,
    knownUsernames: known,
    want: 2,
    maxChecks: 5,
    pauseMs: 0,
    fetcher: mockFetch,
  });

  assert.equal(outcome.found.length, 2);
  assert.equal(outcome.checked, 2);
  assert.ok(outcome.found.every((r) => r.username !== 'about'));
});

test('pickCandidates supports palindrome, cvcvc, rare_free patterns and prefix', async () => {
  const { isPalindrome, matchesPersonalFilter } = await import('./candidates.ts');

  const palindromes = pickCandidates({
    count: 8,
    minTon: 10,
    wordsOnly: false,
    pattern: 'palindrome',
  });
  assert.ok(palindromes.length > 0);
  assert.ok(palindromes.every((c) => isPalindrome(c.username) && c.ton >= 10));

  const prefixed = pickCandidates({
    count: 6,
    minTon: 5,
    wordsOnly: false,
    prefix: 'be',
  });
  assert.ok(prefixed.length > 0);
  assert.ok(prefixed.every((c) => c.username.startsWith('be')));

  assert.equal(
    matchesPersonalFilter('bapab', 20, false, {
      minTon: 20,
      wordsOnly: false,
      pattern: 'palindrome',
      prefix: 'ba',
    }),
    true,
  );
  assert.equal(
    matchesPersonalFilter('qaxez', 20, false, {
      minTon: 5,
      wordsOnly: false,
      pattern: 'rare_free',
    }),
    false,
  );
});

test('reserved/banned system usernames are filtered out and checkOneCandidate marks them locked', async () => {
  const { isReservedOrLockedUsername } = await import('./candidates.ts');
  const { checkOneCandidate } = await import('./search.ts');

  assert.equal(isReservedOrLockedUsername('admin'), true);
  assert.equal(isReservedOrLockedUsername('music'), true);
  assert.equal(isReservedOrLockedUsername('bapok'), false);

  let fetchCalls = 0;
  const result = await checkOneCandidate(
    { username: 'admin', ton: 150, isWord: true },
    async () => {
      fetchCalls += 1;
      return { status: 200, ok: true, text: async () => '<html>free</html>' };
    },
  );
  assert.equal(result.status, 'locked');
  assert.equal(fetchCalls, 0);

  const candidates = pickCandidates({
    count: 50,
    minTon: 5,
    wordsOnly: true,
  });
  assert.ok(candidates.every((c) => !isReservedOrLockedUsername(c.username)));
});

test('smart masks (-io, k*m*t) and doubles pattern filter accurately', async () => {
  const { normalizeFilterMask, matchesMask, hasDoubleLetters } = await import(
    './candidates.ts'
  );

  assert.equal(normalizeFilterMask('-io'), '***io');
  assert.equal(normalizeFilterMask('k*m*t'), 'k*m*t');
  assert.equal(normalizeFilterMask('be*'), 'be***');
  assert.equal(matchesMask('belio', '***io'), true);
  assert.equal(matchesMask('belto', '***io'), false);
  assert.equal(matchesMask('kamot', 'k*m*t'), true);
  assert.equal(hasDoubleLetters('ballo'), true);
  assert.equal(hasDoubleLetters('belto'), false);

  const ioPack = pickCandidates({
    count: 6,
    minTon: 5,
    wordsOnly: false,
    mask: '-io',
  });
  assert.ok(ioPack.length > 0);
  assert.ok(ioPack.every((c) => c.username.endsWith('io')));

  const doublesPack = pickCandidates({
    count: 6,
    minTon: 5,
    wordsOnly: false,
    pattern: 'doubles',
  });
  assert.ok(doublesPack.length > 0);
  assert.ok(doublesPack.every((c) => hasDoubleLetters(c.username)));

  const sixLetterWords = pickCandidates({
    count: 8,
    minTon: 20,
    wordsOnly: true,
    lengthMode: '6',
  });
  assert.ok(sixLetterWords.length > 0);
  assert.ok(
    sixLetterWords.every((c) => c.username.length === 6 && c.isWord && c.ton >= 20),
  );

  assert.equal(normalizeFilterMask('-lux'), '***lux');
  assert.equal(matchesMask('velux', '**lux'), true);
  assert.equal(matchesMask('neolux', '***lux'), true);
  assert.ok(estimateTon('aurora').isWord);
  assert.ok(estimateTon('aurora').ton >= 40);
});

