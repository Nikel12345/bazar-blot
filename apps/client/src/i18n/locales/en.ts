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
    onlineBotPartner: 'Online with your partner',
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
    title: 'Partner settings',
    intro: '{name} is your partner and plays by your rules. Tap a rule to read its wording from the rulebook.',
    close: 'Close',
    enabled: '“Yes” on {on} of {total}',
    reset: 'Defaults',
    yes: 'Yes',
    no: 'No',
    ruleAria: 'Rule {n}',
    shadowed: 'No effect while rule {n} is “Yes”',
    original: 'In the rulebook: “{text}”',
    groups: {
      bids: 'Bidding: the partner’s bids',
      support: 'Bidding: answering your bid',
      contra: 'Contra',
      ourContract: 'Play: our contract',
      theirContract: 'Play: opponents’ contract',
      always: 'Play: always',
    },
    rules: {
      1: {
        text: 'In the first round your partner doesn’t name a trump suit without its jack or nine.',
        original: 'In the first round of bidding, don’t name trumps if you have no jack or nine.',
      },
      2: {
        text: 'Without the jack and nine your partner still names trumps if it has a terz with the ace in that suit.',
        original: 'In the first round of bidding, without the jack and nine, name trumps if you have a terz with the ace.',
      },
      3: {
        text: 'With a single ace your partner doesn’t bid no trumps in the first round.',
        original: 'In the first round of bidding, with one ace don’t bid no trumps.',
      },
      4: {
        text: 'With two aces your partner bids A8 or raises the opponent’s bid by one.',
        original:
          'In the first round of bidding, with two aces bid A8 (A means no trumps) or raise the opponent’s bid by one trick. For example, the opponent bid 9 diamonds, you bid A10.',
      },
      5: {
        text: 'With two bare aces (no tens) — also A8 or +1, but no higher than 10.',
        original: 'In the first round, with two bare aces bid A8 or raise the bid by one, to no more than 10 tricks.',
      },
      6: {
        text: 'With three aces your partner bids A9 or raises the opponent’s bid by two.',
        original: 'In the first round of bidding, with three aces bid A9 or raise the opponent’s bid by two.',
      },
      7: {
        text: 'You bid no trumps — your partner raises by the number of its aces.',
        original: 'If your partner bid no trumps, raise the bid by the number of your aces.',
      },
      8: {
        text: 'Opponents play no trumps — your partner leads an ace; without an ace, a king; without a king, a queen.',
        original: 'If the opponents bid no trumps, lead an ace; if you have no ace, lead a king; if no king, a queen.',
      },
      9: {
        text: 'Opponents play no trumps and your partner has no ace — it leads a king if it also holds the ten of that suit.',
        original: 'If the opponent bid no trumps and you have no ace, lead a king if you also have the ten of that suit.',
      },
      10: {
        text: 'With a jack or nine your partner opens the bidding at 8 or raises the opponent’s bid by one.',
        original: 'If you hold a jack or a nine, open the bidding at 8 tricks or raise the opponent’s bid by one trick.',
      },
      11: {
        text: 'Three trumps with the jack and nine — your partner bids 9 or raises the opponent’s bid by two.',
        original:
          'If you hold at least three trumps, including the jack and nine, bid 9 tricks or raise the opponent’s bid by two tricks.',
      },
      12: {
        text: 'Four or more trumps with the jack and nine — your partner bids 10 or raises the opponent’s bid by two.',
        original:
          'If you hold four or more trumps, including the jack and nine, open the bidding at 10 tricks or raise the opponent’s bid by two tricks.',
      },
      13: {
        text: 'Nine, ace and one more trump plus a long suit with the ace and ten — your partner bids 8.',
        original:
          'If on your turn in the first round you have the nine, the ace and one more trump, bid 8 if your long suit has the ace, the ten and one more card.',
      },
      14: {
        text: 'Your partner has neither the jack nor the nine of your suit — it doesn’t raise in the first round.',
        original: 'If I bid 8 tricks and you have no jack or nine, don’t raise in the first round.',
      },
      15: {
        text: 'Your partner raises your bid by one for the jack and one for the nine of your suit, plus the number of its aces (except the trump ace).',
        original:
          'If I bid 8 tricks and you have the jack or nine of trumps, raise by one trick for the jack or nine and by the number of your aces, not counting the trump ace. For example, the opponent bid 8 diamonds, your partner bid 9 spades, you have the nine of spades and two aces — raise by three.',
      },
      16: {
        text: 'Your partner has a bare jack or nine in your suit — it raises by one.',
        original: 'If I bid 8 tricks and you have a bare jack or nine in that suit, raise by one trick.',
      },
      17: {
        text: 'Your partner never says contra.',
        original: 'Never say contra.',
      },
      18: {
        text: 'Your partner doesn’t say contra while you are still bidding.',
        original: 'Don’t say contra while I’m bidding.',
      },
      19: {
        text: 'On your trump lead your partner discards the suit opposite to its ace: ace of spades — it discards clubs.',
        original:
          'If I named trumps, on my trump lead discard the opposite suit. For example, if you have the ace of spades, discard clubs.',
      },
      20: {
        text: 'Your partner named trumps — after trumps it leads the suit opposite to your discard on the first trump, and never the discarded suit.',
        original:
          'If you named trumps, after the trumps lead the suit opposite to the one I discarded on the first trump. For example, diamonds are trumps and I discarded a spade — lead clubs. If you have no opposite suit, never lead the suit I discarded on your trump.',
      },
      21: {
        text: 'You discarded an ace on your partner’s trump or showed a terz with the ace — after trumps your partner leads that suit.',
        original:
          'If you are playing trumps and I discarded an ace or showed a terz with the ace, then after drawing the opponents’ trumps lead the suit where I showed the terz with the ace or discarded the ace on your trump.',
      },
      22: {
        text: 'Your partner declared — it doesn’t lead the suit you discarded on the first trump.',
        original: 'If you declared the game, don’t lead the suit I discarded on the first trump.',
      },
      23: {
        text: 'You have a terz with the ace — your partner leads the ten of that suit.',
        original: 'If I have a terz with the ace, lead the ten of that suit.',
      },
      24: {
        text: 'You backed your partner’s bid with a jack or nine — it gives you the lead in trumps.',
        original: 'If your partner raised your bid for a jack or nine, give your partner the lead in trumps.',
      },
      25: {
        text: 'Your partner named trumps with the jack, then you bid capot — it plays the jack and gives you the lead to your nine.',
        original:
          'If you named trumps with the jack and after the bidding your partner bid capot, play the jack and give your partner the lead to the nine.',
      },
      26: {
        text: 'Our no-trump game (not capot) — your partner lets the opponents have their tricks and takes the last one.',
        original:
          'If our team is playing no trumps but didn’t bid capot, let the opponents take their tricks and take the last trick.',
      },
      27: {
        text: 'From the second round your partner raises the bid based on its cards.',
        original: 'From the second round of bidding you may raise the bid, taking your cards into account.',
      },
      28: {
        text: 'You named trumps, the opponents bid capot in another suit, you said contra — your partner’s opening lead is in your suit.',
        original:
          'When I named trumps and the opponents bid capot in another suit: if you are on lead and I said contra, lead the suit you bid.',
      },
      29: {
        text: 'You opened the bidding at 10 — your partner doesn’t change trumps without a “50” with the jack and nine.',
        original:
          'If I bid 10 tricks on my first turn, don’t change trumps unless you have at least a “50” with the jack and nine.',
      },
      30: {
        text: 'You bid A8 and your partner has no ace — it names trumps with the jack and two more cards of that suit.',
        original: 'If I bid A8 and you have no ace, name trumps with the jack if you have at least two more cards of that suit.',
      },
      31: {
        text: 'No trumps and you have two aces left — your partner doesn’t take the seventh trick but passes you the lead.',
        original: 'If in a no-trump game I have two aces left, don’t take the seventh trick — pass the lead to me.',
      },
      32: {
        text: 'You led and your partner won the trick — it returns your suit.',
        original: 'If the opponent named trumps, I led and you won the trick — lead back the suit I led.',
      },
      33: {
        text: 'On lead, your partner leads a suit in which it has a single card.',
        original: 'If the opponent named trumps and you are on lead, lead a suit in which you hold only one card.',
      },
      34: {
        text: 'Your partner counts points and drops valuable cards it doesn’t need onto your trick.',
        original:
          'After each round of play, count how many points the opponent has taken. Drop onto my trick the card that is enough to keep the opponent from making the contract.',
      },
      35: {
        text: 'On your ace your partner plays its ten.',
        original: 'If the opponent named trumps, drop a ten on my ace.',
      },
      36: {
        text: 'You named trumps — on your trump lead your partner discards a bare ten.',
        original: 'If I named trumps, discard a bare ten on my trump lead.',
      },
      37: {
        text: 'You are playing trumps — your partner keeps its winners: the ace and a doubleton ten.',
        original: 'If I am playing trumps, don’t discard winners — an ace or a ten with one guard.',
      },
      38: {
        text: 'Opponents bid capot in no trumps — your partner keeps a king with two guards and doesn’t lead that suit.',
        original: 'If the opponent bid capot in a no-trump game, don’t discard a king with two guards and don’t lead that suit.',
      },
      39: {
        text: 'You bid capot in no trumps — your partner cashes its aces and gives you the lead.',
        original: 'If I bid capot in no trumps, take the trick with your ace and give the lead to me.',
      },
      40: {
        text: 'You named trumps with the jack; your partner has the nine, two more trumps and all the other tricks — it bids capot.',
        original:
          'If I named trumps with the jack and you have the nine and two more trumps, bid capot if you take all the remaining tricks.',
      },
      41: {
        text: 'You bid A8 first and your partner has an ace — you take turns raising by one for each extra trick; at 8 tricks, capot.',
        original:
          'If I’m on lead, I bid A8, and you have an ace and raised by one — we take turns raising by one if we take another trick. If we reach 8 tricks, we declare capot.',
      },
      42: {
        text: 'We bid no trumps out of turn and hold 4 aces — we take turns raising by one for each ten; at 8 tricks, capot.',
        original:
          'If we bid no trumps when the opponents were on lead and we have 4 aces, we take turns raising the bid by one if we also have a ten. At 8 tricks we declare capot.',
      },
      43: {
        text:
          'Your partner bids 8 only on a set hand: four trumps with the jack; three with the jack plus an ace; four with the nine plus an ace; three with the nine plus an ace-ten, a terz with the ace, or two aces.',
        original:
          'On lead the partner bids 8 with: three trumps with the nine plus A and 10 in one side suit; three with the nine plus a Q, K, A terz; three with the nine plus two aces; three with the jack plus a side ace; four with the nine plus a side ace; four with the jack; two aces.',
      },
      44: {
        text:
          'With the jack, nine and more trumps your partner bids 9; with the ace of trumps too, or six trumps — 10. It raises an opponent’s bid by two.',
        original:
          '9: three trumps with jack and nine plus a side ace; four or more with jack and nine; three aces. 10: four or more with jack, nine and the ace of trumps (for example 9, J, A and 7); six trumps with the 9 and J.',
      },
      45: {
        text:
          'The opponent bid 8–11 — your partner overcalls only on a set hand: by one with an ordinary hand, by two with a strong one.',
        original:
          'If the opponent bid 8 or 9: one trick more with hand 1, two more with hand 2. If 10 or 11: one more with three trumps with the nine and a long suit, four with the nine or jack and an ace, or an ace and a long suit; two more with jack-nine and a long suit, four with jack-nine and an ace, or three aces.',
      },
      46: {
        text:
          'You bid 8 — with the jack or nine your partner adds one, plus one per ace, even if the opponent overcalled. With a bare jack or nine it adds only one.',
        original:
          'If the nine or jack of trumps is bare, add one trick. If not, add one for the trump and as many as you have aces. For example, the player bid 8, the opponent 10, the partner has the nine and two aces — it bids 13.',
      },
      47: {
        text: 'You opened trumps at 9 or raised the opponent’s bid by two — your partner adds one for each side ace.',
        original:
          'If the player bid trumps at 9 or raised the opponent’s bid by 2, the partner raises by the number of aces. For example, opponent 8, player 10, opponent 12: with one ace 13, with two 14, with three 15.',
      },
      48: {
        text:
          'You bid no trumps — your partner adds the number of its aces, even if the opponent overcalled. Over A9 it adds the number of tricks it takes.',
        original:
          'If the player bid A, the partner raises the last bid by the number of aces. If the player bid A9, by the number of tricks it takes: for example, ace, 10 and king — by three.',
      },
      49: {
        text: 'You and your partner hold four aces — each round it adds the tricks it hasn’t shown yet, and at eight it bids capot.',
        original:
          'If the bidding shows that the player and the partner have 4 aces, each round add the number of tricks they take. If that makes 8, bid capot.',
      },
      50: {
        text:
          'Your partner doesn’t bid above a limit: 13 without a terz or better, 12–18 with a “50”, 19–21 with a “100”, depending on the jack, belote and aces.',
        original:
          'Without a terz or better — 13 at most; 4 aces without capot — 13; “50” with the jack — 14, with an ace 15; “50” without the jack — 12, with an ace 14; “50” with belote — 16, with an ace 18; “100” with belote but no nine — 19 or 21; “100” without belote — 19 or 20.',
      },
      51: {
        text:
          'Four of a kind: with four jacks your partner names a new suit each round; with nines, queens or kings — a suit with good trumps; with tens and an ace — A8.',
        original:
          'With four jacks, name every suit in turn, one per round, so the player can choose trumps. With 4 nines, name a suit with at least three trumps including the nine. With 4 kings or queens, the same or better. With 4 tens, bid A8 if you have at least one ace.',
      },
      52: {
        text:
          'In the second round your partner adds up to two for a terz with the ace, up to three for a “50”, up to five for four kings or queens. If you both passed, it may name a five-card suit with a Q, K, A terz.',
        original:
          'In the second round the partner may raise by two with a terz with the ace, by 3 with a 50, by 5 with 4 kings or 4 queens. If the partner and the player passed, name trumps with 5 cards of one suit including a Q, K, A terz.',
      },
      53: {
        text: 'Your partner leads first and has six cards of one suit with the ace and ten — it bids A8.',
        original: 'If the partner is on lead and has six cards of a suit with the two top ones, bid A8.',
      },
      54: {
        text:
          'Your partner says contra only after you pass, never on 8, 9 or 10, and considers whether the opponents may hold a “50”, “100” or four of a kind.',
        original:
          'Don’t say contra until the player has passed. Don’t say contra on 8, 9 or 10 tricks. Before contra, work out from your cards whether the opponent may have a 50, a 100 or four of a kind.',
      },
      55: {
        text:
          'Your partner bid 8 and you didn’t support: with weak trumps it leads an ace and repeats the suit; with four and the nine — the queen, king or ten of trumps; with the jack — the jack, then trumps again.',
        original:
          'Three trumps with the nine or jack and an ace — don’t lead trumps: lead the ace, then continue the suit. Four with the nine and an ace — lead the queen, king or ten of trumps. Four with the jack — lead the jack and repeat trumps.',
      },
      56: {
        text:
          'Your partner bid 8 and you supported: it leads the ten, king, queen or a low trump. With the jack and a raise of two or more — the jack, then it passes the lead to you.',
        original:
          'With the nine — lead trumps, but not the nine or the ace: the ten, king, queen, 7 or 8. With the jack and a raise of 1 — the same; a raise of 2 or more — lead the jack, then pass the lead to the player.',
      },
      57: {
        text:
          'Your partner bid no trumps and has a long suit with the ace, ten and king — it cashes the other aces, then the whole long suit, then passes the lead to you.',
        original:
          'If the bid is A8 and you have a long suit, first take your ace, then play the long suit — ace, ten and king; with four, five or six cards take all the tricks and pass the lead to the player.',
      },
      58: {
        text:
          'Your partner bid no trumps without a long suit — it doesn’t lead aces but the king of another suit, or the queen if there is no king.',
        original:
          'If the bid is A8 and you have no long suit, don’t lead aces: lead the king of another suit, or the queen if you have no king. From a ten lead only the king. If you have an ace and 4 cards in that suit, lead the ace and repeat.',
      },
      59: {
        text:
          'Your partner bid 9 or more without your support: after trumps it leads the suit where you showed strength; it holds back a bare ace and leads a king.',
        original:
          'Play your top trumps in turn and don’t lead a bare ace; lead the king of another suit. If the player showed a terz with the ten, or bid a suit where the partner has the ace, after trumps take the ace and lead that suit.',
      },
      60: {
        text:
          'Your partner doesn’t lead the suit you first discarded on its trump, or on its suit at no trumps. A discarded ace is an invitation instead. This also applies when you supported its bid.',
        original:
          'Never lead the suit the player discarded on your first trump, or on your suit at no trumps. You may lead a suit if the player discarded its ace or showed a terz with the ace.',
      },
      61: {
        text: 'You bid capot at no trumps — your partner takes all its sure tricks and leads the suit you bid earlier.',
        original:
          'The player bid a trump suit and the partner bid A9. If the player bid capot, take your tricks and pass the lead to the player in the suit they bid.',
      },
      62: {
        text: 'When discarding the reverse suit on your trump, your partner keeps a long suit with the ten.',
        original:
          'On the first trump the partner discards the reverse suit of its ace. Don’t discard a long suit if it has the ten.',
      },
      63: {
        text: 'In our contract your partner puts the ten of the suit on your ace, but doesn’t discard tens on your trumps.',
        original:
          'If the player leads and it isn’t a trump, put your ten on their ace. If the player showed a terz with the ace and the partner has the ten of that suit, it must give the ten to the ace. The partner doesn’t discard tens when the player named trumps.',
      },
      64: {
        text: 'At our no trumps your partner puts the ace on your ten only if it has a terz with the ace in that suit.',
        original: 'With an A9 bid the partner puts the ace on the player’s ten only when it has a terz with the ace in that suit.',
      },
      65: {
        text:
          'Your partner’s first lead against their trumps: if the bidder plays next — a trump; with few trumps — a single card; with three or more — your suit or its long suit.',
        original:
          'If an opponent named trumps and the player plays after that opponent, the partner should lead a trump. With few trumps it should lead a bare suit in the first round. With three or more — a long suit or the suit the player bid.',
      },
      66: {
        text: 'Against their trumps your partner leads an ace, and if you didn’t give the ten, repeats the suit.',
        original: 'The partner should lead an ace; if the player didn’t give the ten, the partner should repeat the suit.',
      },
      67: {
        text: 'In their contract your partner always puts the ten of the suit on their king.',
        original: 'When the opponents are playing, always put the ten on the king.',
      },
    },
  },
};
