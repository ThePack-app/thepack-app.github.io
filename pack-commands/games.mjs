import { el, button, pick, reduced } from './dom.mjs';
function grid(cols) {
  const n = el('div', 'pc-grid');
  n.style.setProperty('--cols', cols);
  return n;
}
function entry(body, label, submit) {
  const input = el('input');
  input.maxLength = 100;
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  const send = button('Submit', () => {
    if (input.value.trim()) submit(input.value.trim());
  });
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      send.click();
    }
  };
  body.append(input, send);
}
export function game(data, ui, body) {
  const { command: id, arg, author, guest, state: s = {}, mine } = data;
  const { review, act, ctx } = ui;
  const text = (t) => body.append(el('span', '', t));
  const options = (values, fn = act) => {
    const row = el('div', 'pc-actions');
    values.forEach((v) => row.append(button(v, () => fn(v))));
    body.append(row);
  };
  if (arg && !(id === 'scramble' && !guest && !review)) text(arg);
  if (review) {
    text('Invitation only · Play starts after someone accepts.');
    return;
  }
  const seat = author === ctx.owner ? 1 : guest === ctx.owner ? 2 : 0;
  if (!guest && !s.done) {
    if (seat === 1) text('Waiting for someone to accept…');
    else if (ctx.writable) options(['Accept', 'Pass']);
    else text('Invitation');
    return;
  }
  const player = (n) => ctx.label(n === 1 ? author : guest);
  if (guest) text(player(1) + ' & ' + player(2));
  const active = !!seat && ctx.writable && !s.done && (!s.turn || s.turn === seat);
  if (s.done) text(s.done + (s.winner ? ' · Winner — ' + player(s.winner) : ''));
  else if (s.turn) text(active ? 'Your turn' : player(s.turn) + ' to play');
  if (s.board) {
    const board = grid(s.width);
    for (const [i, square] of [...s.board].entries()) {
      const labels = s.width === 3 ? { 1: '×', 2: '○' } : { 1: '🔴', 2: '🟡' };
      const col = i % s.width;
      const b = button(
        labels[square] || '·',
        () => act(String(s.width === 3 ? i : col)),
        'pc-btn',
        'Row ' +
          (Math.floor(i / s.width) + 1) +
          ', column ' +
          (col + 1) +
          ' · ' +
          (labels[square] || 'Empty'),
      );
      b.disabled = !active || (s.width === 3 ? square !== '.' : s.board[col] !== '.');
      board.append(b);
    }
    body.append(board);
    return;
  }
  if (s.done && !guest) return;
  if (id === 'rps' || id === 'samepage') {
    if (id === 'samepage') text('What would make today better?');
    if (s.answers) s.answers.forEach((a, i) => text(player(i + 1) + ' · ' + a));
    else if (mine) text('Locked in. Waiting for your partner.');
    else if (active) {
      if (id === 'rps') options(['Rock', 'Paper', 'Scissors']);
      else entry(body, 'Your answer', act);
    }
  }
  if (id === 'cooppuzzle' && mine) text('Your clue is ' + mine + '. Share clues and enter their sum.');
  if (s.hint) text(s.hint);
  if (s.words?.length) text(s.words.join(' → '));
  if (id === 'minigolf') {
    text('Hole ' + s.hole + ' / 3 · Strokes ' + s.shots.join(' – '));
    if (!s.done) text('Distance to cup · ' + s.left.join(' / '));
    if (active) options(['1', '2', '3', '4', '5']);
  }
  if (active && ['wordchain', 'guess', 'scramble', 'cooppuzzle'].includes(id)) {
    entry(body, id === 'wordchain' ? 'Next word' : id === 'scramble' ? 'Unscramble' : 'Your number', act);
  }
}
const questions = {
  animals: [
    ['Which mammal flies?', 'Bat', 'Penguin', 'Squirrel'],
    ['Which animal has three hearts?', 'Octopus', 'Lion', 'Goose'],
  ],
  space: [
    ['Which planet has the shortest year?', 'Mercury', 'Earth', 'Mars'],
    ['Which is a moon of Saturn?', 'Titan', 'Europa', 'Phobos'],
  ],
  science: [
    ['Which gas do plants absorb for photosynthesis?', 'Carbon dioxide', 'Helium', 'Hydrogen'],
    ['What does a barometer measure?', 'Air pressure', 'Rainfall', 'Temperature'],
  ],
  emojiquiz: [
    ['🌧️ + 🎀', 'Rainbow', 'Umbrella', 'Snowflake'],
    ['🦁 + 👑', 'The Lion King', 'Jungle Book', 'Ice Age'],
    ['🥜 + 🧈', 'Peanut butter', 'Toast', 'Trail mix'],
  ],
};
function shuffled(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function solo(id, arg, body, mascot) {
  const result = el('strong', '');
  result.setAttribute('role', 'status');
  const retry = button('Play again', () => {
    body.replaceChildren();
    solo(id, arg, body, mascot);
  });
  const answer = (question, options, correct) => {
    body.append(el('b', '', question));
    for (const option of options)
      body.append(
        button(option, () => {
          result.textContent = option === correct ? 'Correct!' : 'Try again.';
        }),
      );
  };
  if (id === 'trivia' || id === 'emojiquiz') {
    const [q, ...options] = pick(
      questions[id === 'trivia' ? arg || pick(['animals', 'space', 'science']) : id],
    );
    answer(q, shuffled(options), options[0]);
  } else if (id === 'cupshuffle') {
    const board = grid(3),
      star = pick([0, 1, 2]),
      end = pick([0, 1, 2]);
    const cups = [0, 1, 2].map((i) =>
      button(i === star ? '⭐' : '🥤', () => {
        if (i === end) {
          cups[i].textContent = '⭐';
          result.textContent = 'Found it!';
        } else result.textContent = 'Try another cup.';
      }),
    );
    board.append(...cups);
    body.append(board);
    for (const cup of cups) cup.disabled = true;
    setTimeout(() => {
      if (!board.isConnected) return;
      cups.forEach((cup, i) => {
        cup.textContent = '🥤';
        if (!reduced())
          cup.animate(
            [
              { transform: 'translateX(0)' },
              { transform: 'translateX(' + (((i + end - star + 3) % 3) - i) * 105 + '%)' },
            ],
            { duration: 850 },
          );
      });
      setTimeout(() => {
        cups.forEach((c) => (c.disabled = false));
      }, 850);
    }, 900);
  } else if (id === 'maze') {
    const board = grid(5),
      map = '..#...##.#...#.##....#.G.';
    let pos = 0;
    function paint() {
      board.replaceChildren(
        ...[...map].map((v, i) =>
          el(
            'span',
            '',
            pos === i ? (mascot === 'bunny' ? '🐰' : mascot) : v === '#' ? '🟫' : v === 'G' ? '🏁' : '·',
          ),
        ),
      );
      if (map[pos] === 'G') result.textContent = 'You made it!';
    }
    body.append(board);
    paint();
    const moves = el('div', 'pc-actions');
    for (const [dir, delta] of [
      ['←', -1],
      ['↑', -5],
      ['↓', 5],
      ['→', 1],
    ])
      moves.append(
        button(dir, () => {
          const to = pos + delta;
          if (!map[to] || map[to] === '#' || Math.abs((pos % 5) - (to % 5)) > 1) return;
          pos = to;
          paint();
        }),
      );
    body.append(moves);
  } else if (id === 'memory') {
    const board = grid(4),
      deck = shuffled(['🐸', '🍀', '🦊', '🎈', '🐸', '🍀', '🦊', '🎈']);
    let first,
      locked = false,
      matched = 0;
    for (const face of deck) {
      const b = button('?', () => {
        if (locked) return;
        b.textContent = face;
        b.disabled = true;
        if (!first) {
          first = b;
          return;
        }
        if (first.textContent === face) {
          first = null;
          if (++matched === 4) result.textContent = 'All matched!';
          return;
        }
        locked = true;
        setTimeout(() => {
          for (const n of [first, b]) {
            n.disabled = false;
            n.textContent = '?';
          }
          first = null;
          locked = false;
        }, 710);
      });
      board.append(b);
    }
    body.append(board);
  } else if (id === 'sudoku') {
    const board = grid(4),
      digits = shuffled(['1', '2', '3', '4']);
    body.append(el('span', '', 'Use 1–4 once per row, column and 2 × 2 box.'));
    for (const [i, n] of [...'1234341221434321'].entries()) {
      const f = el('input');
      f.inputMode = 'numeric';
      f.maxLength = 1;
      f.setAttribute('aria-label', 'Square ' + (i + 1));
      if ('1..4.41221..4..1'[i] !== '.') {
        f.value = digits[n - 1];
        f.readOnly = true;
      }
      board.append(f);
    }
    body.append(
      board,
      button('Check', () => {
        const cells = [...board.children].map((f) => f.value);
        const groups = [0, 1, 2, 3].flatMap((i) => [
          cells.slice(4 * i, 4 * i + 4),
          cells.filter((v, k) => k % 4 === i),
          cells.filter((v, k) => Math.floor(k / 8) * 2 + Math.floor((k % 4) / 2) === i),
        ]);
        result.textContent = groups.every((g) => g.sort().join('') === '1234') ? 'Solved!' : 'Keep going.';
      }),
    );
  }
  body.append(result, retry);
}
