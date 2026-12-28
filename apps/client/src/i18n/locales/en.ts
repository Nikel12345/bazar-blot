import type { Messages } from './index';

/** Английский. Термины армянского блота (terz, capot, contra) оставлены как в игре. */
export const en: Messages = {
  languageName: 'English',

  app: {
    title: 'Blot',
  },

  suits: { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' },
  card: '{rank} of {suit}',

  seats: { 0: 'You', 1: 'Arthur', 2: 'David', 3: 'Ruben' },
  teams: { 0: 'Us', 1: 'Them' },

  bids: {
    capot: 'Capot',
    capotShort: 'CAP',
    noTrump: 'A',
    noTrumpFull: 'No trumps',
  },
  calls: { pass: 'Pass', contra: 'Contra!', recontra: 'Recontra!' },
  doubling: { contra: 'contra', recontra: 'recontra' },
  doublingMark: { contra: 'C', recontra: 'RC' },
  combos: {
    names: { terz: 'Terz', fifty: '50', hundred: '100', kare: 'Four of a kind' },
  },
  announce: { blot: 'Blot!', reblot: 'Reblot!' },

  hud: {
    menu: 'Menu',
    scoreAria: 'Match score: us {we}, them {they}',
    dealPointsAria: 'Points this deal: us {we}, them {they}',
    contractAria: 'Contract: {bid} — {team}',
    lastTrick: 'Last trick',
    firstPlayer: 'Leads first',
    revealAria: 'Combination: {seat}',
  },

  bidding: {
    pass: 'Pass',
    play: 'Bid',
    less: 'Lower',
    more: 'Higher',
    contra: 'Contra',
    recontra: 'Recontra',
  },

  declare: { yes: 'Declare', no: 'Don’t declare' },

  round: {
    title: 'Round result',
    us: 'Our team',
    them: 'Their team',
    cards: 'Card points',
    contract: 'Contract',
    blot: 'Blot',
    failed: 'Contract failed',
    total: 'Points:',
  },

  matchOver: {
    aria: 'Match result',
    won: 'Victory!',
    lost: 'Defeat',
  },

  home: {
    bots: 'Play with bots',
    online: 'Play online',
    onlineBotPartner: 'Online with a bot partner',
  },

  online: {
    modes: { team: 'Two on two', duel: 'One on one' },
    duelNote: 'Partners are bots',
    connecting: 'Connecting to the server…',
    lost: 'No connection to the server. Reconnecting…',
    replaced: 'You joined the game in another tab or on another device',
    searching: 'Looking for a table…',
    waiting: 'Waiting for players: {n} of {total}',
    free: 'Free',
    bot: 'bot',
    offline: 'offline',
    leave: 'Leave',
    leaveTitle: 'Leave the game?',
    leaveNote: 'A bot will finish it for you.',
    stay: 'Stay',
    bots: { 0: 'Aram', 1: 'Arthur', 2: 'David', 3: 'Ruben' },
    errors: {
      'bad-message': 'Connection error',
      'not-found': 'Table not found',
      full: 'The table is full',
      started: 'The game has already started',
      'seat-taken': 'The seat is taken',
      'not-host': 'Only the table creator can start',
      'not-at-table': 'You are not at a table',
      'illegal-move': 'You cannot make that move now',
      'login-failed': 'Could not sign in',
      'login-taken': 'This sign-in is already linked to another profile',
      'no-chips': 'Not enough chips for the stake',
      internal: 'Server error',
    },
  },

  money: {
    balance: 'Chips: {n}',
    stake: 'Stake: {stake} · you have {balance}',
    bonus: 'Daily bonus: +{n}',
    noChips: 'Not enough chips for the stake ({stake}). You get a +{bonus} bonus every day.',
    won: 'Won: +{n}',
    lost: 'Lost: −{n}',
    even: 'Stake returned',
  },

  login: {
    prompt: 'Sign in to play',
    with: 'Sign in with {provider}',
    soon: 'Sign-in with Telegram is coming soon',
    secureOnly: 'Google sign-in only works on the secure site (https)',
    googleFailed: 'Could not load Google sign-in',
    googleError: 'Google sign-in failed',
    googleNoAccount: 'No Google account on this phone — add one in Settings',
    pickTitle: 'Choose an account',
    pickNote: 'Test sign-in: a stand-in for {provider}, for testing only.',
    cancel: 'Cancel',
  },

  profile: {
    title: 'Profile',
    name: 'Name',
    save: 'Save',
    signedIn: 'Sign in the same way on any device to open this profile.',
    link: 'Link {provider}',
    linked: '{provider} linked',
    logout: 'Sign out',
    back: 'Back',
  },

  menu: {
    newGame: 'New game',
    mainMenu: 'Main menu',
    match: 'Playing to {target} · deal {n}',
    language: 'Language',
    close: 'Close',
  },

  clone: {
    title: 'Clone settings',
    intro: '{name} is your clone and plays by these rules. Tap a rule to read its wording from the rulebook.',
    close: 'Close',
    enabled: '“Yes” on {on} of {total}',
    reset: 'Defaults',
    yes: 'Yes',
    no: 'No',
    ruleAria: 'Rule {n}',
    shadowed: 'No effect while rule {n} is “Yes”',
    original: 'In the rulebook: “{text}”',
    groups: {
      bids: 'Bidding: the clone’s bids',
      support: 'Bidding: answering your bid',
      contra: 'Contra',
      ourContract: 'Play: our contract',
      theirContract: 'Play: opponents’ contract',
      always: 'Play: always',
    },
    rules: {
      1: {
        text: 'In the first round the clone doesn’t name a trump suit without its jack or nine.',
        original: 'In the first round of bidding, don’t name trumps if you have no jack or nine.',
      },
      2: {
        text: 'Without the jack and nine the clone still names trumps if it has a terz with the ace in that suit.',
        original: 'In the first round of bidding, without the jack and nine, name trumps if you have a terz with the ace.',
      },
      3: {
        text: 'With a single ace the clone doesn’t bid no trumps in the first round.',
        original: 'In the first round of bidding, with one ace don’t bid no trumps.',
      },
      4: {
        text: 'With two aces the clone bids A8 or raises the opponent’s bid by one.',
        original:
          'In the first round of bidding, with two aces bid A8 (A means no trumps) or raise the opponent’s bid by one trick. For example, the opponent bid 9 diamonds, you bid A10.',
      },
      5: {
        text: 'With two bare aces (no tens) — also A8 or +1, but no higher than 10.',
        original: 'In the first round, with two bare aces bid A8 or raise the bid by one, to no more than 10 tricks.',
      },
      6: {
        text: 'With three aces the clone bids A9 or raises the opponent’s bid by two.',
        original: 'In the first round of bidding, with three aces bid A9 or raise the opponent’s bid by two.',
      },
      7: {
        text: 'You bid no trumps — the clone raises by the number of its aces.',
        original: 'If your partner bid no trumps, raise the bid by the number of your aces.',
      },
      8: {
        text: 'Opponents play no trumps — the clone leads an ace; without an ace, a king; without a king, a queen.',
        original: 'If the opponents bid no trumps, lead an ace; if you have no ace, lead a king; if no king, a queen.',
      },
      9: {
        text: 'Opponents play no trumps and the clone has no ace — it leads a king if it also holds the ten of that suit.',
        original: 'If the opponent bid no trumps and you have no ace, lead a king if you also have the ten of that suit.',
      },
      10: {
        text: 'With a jack or nine the clone opens the bidding at 8 or raises the opponent’s bid by one.',
        original: 'If you hold a jack or a nine, open the bidding at 8 tricks or raise the opponent’s bid by one trick.',
      },
      11: {
        text: 'Three trumps with the jack and nine — the clone bids 9 or raises the opponent’s bid by two.',
        original:
          'If you hold at least three trumps, including the jack and nine, bid 9 tricks or raise the opponent’s bid by two tricks.',
      },
      12: {
        text: 'Four or more trumps with the jack and nine — the clone bids 10 or raises the opponent’s bid by two.',
        original:
          'If you hold four or more trumps, including the jack and nine, open the bidding at 10 tricks or raise the opponent’s bid by two tricks.',
      },
      13: {
        text: 'Nine, ace and one more trump plus a long suit with the ace and ten — the clone bids 8.',
        original:
          'If on your turn in the first round you have the nine, the ace and one more trump, bid 8 if your long suit has the ace, the ten and one more card.',
      },
      14: {
        text: 'The clone has neither the jack nor the nine of your suit — it doesn’t raise in the first round.',
        original: 'If I bid 8 tricks and you have no jack or nine, don’t raise in the first round.',
      },
      15: {
        text: 'The clone raises your bid by one for the jack and one for the nine of your suit, plus the number of its aces (except the trump ace).',
        original:
          'If I bid 8 tricks and you have the jack or nine of trumps, raise by one trick for the jack or nine and by the number of your aces, not counting the trump ace. For example, the opponent bid 8 diamonds, your partner bid 9 spades, you have the nine of spades and two aces — raise by three.',
      },
      16: {
        text: 'The clone has a bare jack or nine in your suit — it raises by one.',
        original: 'If I bid 8 tricks and you have a bare jack or nine in that suit, raise by one trick.',
      },
      17: {
        text: 'The clone never says contra.',
        original: 'Never say contra.',
      },
      18: {
        text: 'The clone doesn’t say contra while you are still bidding.',
        original: 'Don’t say contra while I’m bidding.',
      },
      19: {
        text: 'On your trump lead the clone discards the suit opposite to its ace: ace of spades — it discards clubs.',
        original:
          'If I named trumps, on my trump lead discard the opposite suit. For example, if you have the ace of spades, discard clubs.',
      },
      20: {
        text: 'The clone named trumps — after trumps it leads the suit opposite to your discard on the first trump, and never the discarded suit.',
        original:
          'If you named trumps, after the trumps lead the suit opposite to the one I discarded on the first trump. For example, diamonds are trumps and I discarded a spade — lead clubs. If you have no opposite suit, never lead the suit I discarded on your trump.',
      },
      21: {
        text: 'You discarded an ace on the clone’s trump or showed a terz with the ace — after trumps the clone leads that suit.',
        original:
          'If you are playing trumps and I discarded an ace or showed a terz with the ace, then after drawing the opponents’ trumps lead the suit where I showed the terz with the ace or discarded the ace on your trump.',
      },
      22: {
        text: 'The clone declared — it doesn’t lead the suit you discarded on the first trump.',
        original: 'If you declared the game, don’t lead the suit I discarded on the first trump.',
      },
      23: {
        text: 'You have a terz with the ace — the clone leads the ten of that suit.',
        original: 'If I have a terz with the ace, lead the ten of that suit.',
      },
      24: {
        text: 'You backed the clone’s bid with a jack or nine — it gives you the lead in trumps.',
        original: 'If your partner raised your bid for a jack or nine, give your partner the lead in trumps.',
      },
      25: {
        text: 'The clone named trumps with the jack, then you bid capot — it plays the jack and gives you the lead to your nine.',
        original:
          'If you named trumps with the jack and after the bidding your partner bid capot, play the jack and give your partner the lead to the nine.',
      },
      26: {
        text: 'Our no-trump game (not capot) — the clone lets the opponents have their tricks and takes the last one.',
        original:
          'If our team is playing no trumps but didn’t bid capot, let the opponents take their tricks and take the last trick.',
      },
      27: {
        text: 'From the second round the clone raises the bid based on its cards.',
        original: 'From the second round of bidding you may raise the bid, taking your cards into account.',
      },
      28: {
        text: 'You named trumps, the opponents bid capot in another suit, you said contra — the clone’s opening lead is in your suit.',
        original:
          'When I named trumps and the opponents bid capot in another suit: if you are on lead and I said contra, lead the suit you bid.',
      },
      29: {
        text: 'You opened the bidding at 10 — the clone doesn’t change trumps without a “50” with the jack and nine.',
        original:
          'If I bid 10 tricks on my first turn, don’t change trumps unless you have at least a “50” with the jack and nine.',
      },
      30: {
        text: 'You bid A8 and the clone has no ace — it names trumps with the jack and two more cards of that suit.',
        original: 'If I bid A8 and you have no ace, name trumps with the jack if you have at least two more cards of that suit.',
      },
      31: {
        text: 'No trumps and you have two aces left — the clone doesn’t take the seventh trick but passes you the lead.',
        original: 'If in a no-trump game I have two aces left, don’t take the seventh trick — pass the lead to me.',
      },
      32: {
        text: 'You led and the clone won the trick — it returns your suit.',
        original: 'If the opponent named trumps, I led and you won the trick — lead back the suit I led.',
      },
      33: {
        text: 'On lead, the clone leads a suit in which it has a single card.',
        original: 'If the opponent named trumps and you are on lead, lead a suit in which you hold only one card.',
      },
      34: {
        text: 'The clone counts points and drops valuable cards it doesn’t need onto your trick.',
        original:
          'After each round of play, count how many points the opponent has taken. Drop onto my trick the card that is enough to keep the opponent from making the contract.',
      },
      35: {
        text: 'On your ace the clone plays its ten.',
        original: 'If the opponent named trumps, drop a ten on my ace.',
      },
      36: {
        text: 'You named trumps — on your trump lead the clone discards a bare ten.',
        original: 'If I named trumps, discard a bare ten on my trump lead.',
      },
      37: {
        text: 'You are playing trumps — the clone keeps its winners: the ace and a doubleton ten.',
        original: 'If I am playing trumps, don’t discard winners — an ace or a ten with one guard.',
      },
      38: {
        text: 'Opponents bid capot in no trumps — the clone keeps a king with two guards and doesn’t lead that suit.',
        original: 'If the opponent bid capot in a no-trump game, don’t discard a king with two guards and don’t lead that suit.',
      },
      39: {
        text: 'You bid capot in no trumps — the clone cashes its aces and gives you the lead.',
        original: 'If I bid capot in no trumps, take the trick with your ace and give the lead to me.',
      },
      40: {
        text: 'You named trumps with the jack; the clone has the nine, two more trumps and all the other tricks — it bids capot.',
        original:
          'If I named trumps with the jack and you have the nine and two more trumps, bid capot if you take all the remaining tricks.',
      },
      41: {
        text: 'You bid A8 first and the clone has an ace — you take turns raising by one for each extra trick; at 8 tricks, capot.',
        original:
          'If I’m on lead, I bid A8, and you have an ace and raised by one — we take turns raising by one if we take another trick. If we reach 8 tricks, we declare capot.',
      },
      42: {
        text: 'We bid no trumps out of turn and hold 4 aces — we take turns raising by one for each ten; at 8 tricks, capot.',
        original:
          'If we bid no trumps when the opponents were on lead and we have 4 aces, we take turns raising the bid by one if we also have a ten. At 8 tricks we declare capot.',
      },
    },
  },
};
