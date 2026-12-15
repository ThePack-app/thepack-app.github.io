// Each line is the command name, icon, description, optional argument rule and example.
// The same rules drive completion, local execution, wire validation and SQL generation.
export const commands = new Map();
function add(category, kind, lines) {
  for (const line of lines.trim().split('\n')) {
    const [id, icon, title, rule = 'none', sample = ''] = line.split('~');
    if (commands.has(id)) throw Error('Duplicate command ' + id);
    commands.set(id, {
      id,
      icon,
      title,
      category,
      kind,
      rule,
      sample,
      example: '/' + id + (sample ? ' ' + sample : ''),
      available: (ctx, beta) =>
        (category !== 'Beta access' || (beta === 'owner' && !ctx.group)) &&
        (category !== 'Belmont' || ctx.belmont) &&
        ((kind !== 'invite' && kind !== 'vote') || ctx.shared),
      preview: kind === 'effect' ? (run, arg) => run(id, arg) : null,
    });
  }
}
add(
  'Bunnies',
  'effect',
  `
bunny~🐰~Hop over to your last message
bunnyrain~🐇~A sprinkle of tiny bunnies
bunnygift~🎁~A special delivery
bunnypeek~👀~Just ears and eyes
bunnythief~🥕~Steal a carrot from Send
bunnyband~🥁~A silent marching band
bunnynap~💤~Curl up for a nap
bunnyrace~🏁~Race to the finish
bunnyhat~🎩~A little hat trick
bunnytrail~🐾~Follow the paw prints`,
);
add('Bunnies', 'card', 'bunnydelivery~💌~Bring a sealed note~text~Saved you a seat!');
add(
  'Animals',
  'effect',
  `
lion~🦁~Follow the lion tracks
fox~🦊~A fox on the run
duck~🦆~Duck parade
cat~🐈~Bat a star off the edge
penguin~🐧~Slide across the ice
butterfly~🦋~Circle a message`,
);
add(
  'Celebrate',
  'effect',
  `
confetti~🎊~Shower of confetti
fireworks~🎆~Bloom into sparks
birthday~🎂~Make a wish
highfive~🙌~High five
hearts~💗~Send up hearts
balloons~🎈~Balloon release
trophy~🏆~A victory moment
gg~🎮~Good game!`,
);
add(
  'Atmosphere',
  'effect',
  `
snow~❄️~Soft snowfall
rain~💧~A passing shower
stars~⭐~A starry sky
aurora~🌌~Northern lights
meteor~🌠~A shooting star
bubble~🫧~Floating bubbles
fireflies~✨~Little glowing lights
sparkle~🌟~Stardust`,
);
add(
  'Goofy',
  'effect',
  `
ufo~🛸~Beam up a smiley
portal~🌀~Something pops out
ghost~👻~A friendly wave
boop~🐾~Tap your message
surprise~🎲~Play a random effect`,
);
add('Goofy', 'local', 'pet~🐾~Choose a mascot');
add('Chat tools', 'local', 'help~📖~Open the command guide');
add(
  'Beta access',
  'local',
  `
allow~🔑~Give this contact beta access
revoke~🔒~Remove this contact’s beta access`,
);
add(
  'Chat tools',
  'card',
  `
roll~🎲~Roll a die~sides~20
flip~🪙~Flip a coin
choose~🎯~Make a random choice~list~Pizza | Tacos
spoiler~🙈~Tap to reveal~text~The bunny wins
shrug~🤷~Send a text shrug
tableflip~🙃~Flip a text table`,
);
add('Chat tools', 'vote', 'poll~📊~Vote on a question~poll~Dinner? | Pizza | Tacos');
add(
  'Scenes',
  'effect',
  `
rocket~🚀~Launch from Send
monster~👾~A sneeze blows off a hat
bison~🦬~Belmont pride
dino~🦕~A curious visitor
train~🚂~Your own toy train~emoji~💛
canoe~🛶~Paddle down a tiny stream
tinydoor~🚪~A surprise at the door`,
);
add(
  'Scenes',
  'card',
  `
paperplane~✈️~Unfold a letter~text~See you soon
treasure~🧰~Open a treasure chest~text~💎
film~🎬~Movie title card~text~The great escape
pixel~🕹️~Arcade screen~text~New high score!
levelup~🏅~Award an achievement~text~Best teammate`,
);
add(
  'Styles',
  'card',
  `
postcard~📮~Send a postcard~text~Greetings from camp
comic~💥~Speech bubble~text~Kapow!
breaking~📰~Pack News headline~text~Local bunny wins race
compliment~💐~Give a compliment~text~You nailed it!
capsule~💊~Open a capsule~text~You found me!
receipt~🧾~Print a receipt~text~One heroic rescue`,
);
add(
  'Styles',
  'effect',
  `
slowclap~👏~Three rounds of applause
micdrop~🎤~Drop the mic
stamp~💮~Stamp your message~emoji~🌟`,
);
add(
  'Play',
  'invite',
  `
rps~✌️~Rock, paper, scissors
tictactoe~❌~Three in a row
connect4~🔴~Four in a row
guess~🔢~Guess the secret number~range~1 100
challenge~⚡~Accept or pass~text~Draw a bunny`,
);
add('Play', 'vote', 'thisorthat~⚖️~Quick vote~pair~Beach | Mountains');
add(
  'Play',
  'card',
  `
riddle~❓~Reveal the answer~pair~What has keys but no locks? | Piano
bingo~🎯~Mark your own squares
drawcard~🃏~Draw a playing card`,
);
add('Quick tools', 'vote', 'checklist~☑️~Check items together~list~Bags | Tickets');
add(
  'Quick tools',
  'card',
  `
countdown~⏳~Quiet countdown~minutes~5
copycode~📋~Copyable code~text~console.log(42)
shoutout~📣~Give credit~text~Thanks for helping!`,
);
add(
  'Mascots',
  'effect',
  `
bunnychef~🥞~Flip a pancake
bunnyastronaut~🪐~Float through space
bunnybuilder~🧱~Build a tower
bunnydetective~🔎~Follow the crumbs
bunnyumbrella~☔~Shelter from rain
bunnypaint~🎨~Paint a planet
bunnyknock~🪟~Knock on the window
bunnyphotos~📷~Pretend photo booth
bunnybook~📖~Open a book of stars
bunnysnow~⛄~Build a carrot-eared snowman`,
);
add(
  'Critters',
  'effect',
  `
raccoon~🦝~Roll in the snack cart
frog~🐸~Hop across lily pads
otter~🦦~Float paw in paw
axolotl~🫙~Bubbles from a jar
snail~🐌~Special emoji delivery
bee~🐝~Loop around a message
owl~🦉~Drop off a scroll
seal~🦭~Balance a beach ball
dragon~🐲~Sneeze confetti
chameleon~🦎~Change color~color~green`,
);
add(
  'Tiny worlds',
  'effect',
  `
campfire~🏕️~Glowing embers
snowglobe~🔮~Tap to shake a snowy town
aquarium~🐠~A tiny fish tank
skatepark~🛹~Jump a ramp
cloudcastle~🏰~Build a castle in the sky
moonbase~🌕~Explore the moon
volcano~🌋~Flower eruption
nightdrive~🌃~A drive under the stars
island~🏝️~Grow a palm tree
observatory~🔭~Trace a constellation`,
);
add(
  'Surprises',
  'effect',
  `
vending~🍫~Drop a snack~text~Pretzels
flipbook~📓~A tiny doodle in motion
origami~📃~Fold paper~shape~crane
banner~🎀~Unroll a banner~text~Go team!
doodle~✏️~Draw a little shape~drawing~heart`,
);
add(
  'Surprises',
  'card',
  `
fortune~🥠~A silly cookie
gachapod~🟣~Free sticker surprise
ticket~🎟️~Pretend event ticket~text~Bunny ball
goldstar~⭐~Award a gold star~text~Great idea
reveal~🪙~Tap the silver panel~text~Surprise!`,
);
add(
  'Puzzles',
  'invite',
  `
wordchain~🔤~Take turns linking words
scramble~🔠~Unscramble a word~word~pancake
minigolf~⛳~Three holes for two
cooppuzzle~🧩~Combine two clues`,
);
add(
  'Puzzles',
  'solo',
  `
emojiquiz~🎥~Solve an emoji clue
memory~🧠~Find matching pairs
maze~🧭~Guide your mascot
sudoku~🔢~Solve a 4 × 4 grid
trivia~💡~Pick a quiz category~topic~science
cupshuffle~🥤~Find the star`,
);
add(
  'Useful',
  'vote',
  `
plan~📅~Accept or pass~pair~Study group | Friday at 4
checkin~🙂~Optional emoji check-in`,
);
add(
  'Useful',
  'card',
  `
agenda~🗒️~Meeting agenda~list~Updates | Next steps
timestamps~🌐~Convert to local time~time~18:30
quote~❝~Unverified text you entered~text~Never give up
linkcard~🔗~Preview an HTTPS destination~url~https://example.org/`,
);
add(
  'Useful',
  'local',
  `
timer~⏲️~Start a device timer~minutes~5
focus~🎧~Private focus time~minutes~25
bookmark~🔖~Save or find a message
commandbook~📚~All commands and favorites`,
);
add(
  'Belmont',
  'local',
  `
pfstart~⏱️~Public Forum clock
crossfire~⏰~Start first crossfire
prepclock~⌛~Team prep clock~minutes~3
case~📁~Private case outline~side~pro
flow~📝~Private round notes
ballot~📋~Private judge scorecard
pair~🤝~Open team invitations`,
);
add(
  'Belmont',
  'card',
  `
evidence~📎~Claim and source~pair~Our claim | Source and date
round~🗓️~Draft a round~pair~Room 12 | 10 AM`,
);
add('Belmont', 'invite', 'spar~🎙️~Invite to practice~text~School uniforms');
add('Favorites', 'vote', 'moviepick~🍿~Movie night vote~list~Comedy | Adventure');
add(
  'Favorites',
  'card',
  `
snackpick~🥨~Choose a snack~pair~Chips | Apples
stargift~🌟~A note inside a star~text~You shine!
mixcard~🎵~Recommend a song~pair~Song | Artist`,
);
add('Favorites', 'invite', 'samepage~💭~One question for two');
add(
  'Favorites',
  'effect',
  `
flower~🌷~Grow a paper flower~color~pink
goodnight~🌙~A window at night
sunrise~🌅~Morning over a message`,
);
add(
  'Favorites',
  'local',
  `
packmascot~🐾~Pick your preview mascot
packreplay~↻~Replay here privately`,
);

export const colors = {
  red: '#dc414e',
  orange: '#f99039',
  yellow: '#f4c739',
  green: '#52b978',
  blue: '#448ced',
  purple: '#9666dc',
  pink: '#ef79ac',
  teal: '#149c9c',
};
export function valid(c, arg) {
  if (
    !c ||
    typeof arg !== 'string' ||
    arg.length > 500 ||
    arg.trim() !== arg ||
    /[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(arg)
  )
    return false;
  const parts = arg.split('|').map((p) => p.trim());
  switch (c.rule) {
    case 'none':
      return !arg;
    case 'text':
      return !!arg && (!['vending', 'banner'].includes(c.id) || arg.length <= 32);
    case 'sides':
      return !arg || (/^[1-9]\d{0,3}$/.test(arg) && +arg >= 2);
    case 'minutes':
      return /^[1-9]\d{0,3}$/.test(arg) && +arg <= 1440;
    case 'range':
      return /^\d{1,4} \d{1,4}$/.test(arg) && +arg.split(' ')[0] < +arg.split(' ')[1];
    case 'pair':
    case 'list':
    case 'poll':
      return (
        parts.length >= (c.rule === 'poll' ? 3 : 2) &&
        parts.length <= (c.rule === 'pair' ? 2 : 8) &&
        parts.every((v) => v && v.length <= 180)
      );
    case 'word':
      return /^[a-z]{3,18}$/i.test(arg) && new Set(arg.toLowerCase()).size > 1;
    case 'topic':
      return !arg || /^(science|animals|space)$/.test(arg);
    case 'color':
      return Object.hasOwn(colors, arg);
    case 'shape':
      return /^(crane|boat|star)$/.test(arg);
    case 'drawing':
      return /^(star|heart|flower|planet)$/.test(arg);
    case 'side':
      return /^(pro|con)$/.test(arg);
    case 'emoji':
      return (
        /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation})[\uFE0F\p{Emoji_Modifier}]?\uFE0F?(?:\u200d\p{Extended_Pictographic}\uFE0F?)*$/u.test(
          arg,
        ) && arg.length <= 24
      );
    case 'time':
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(arg);
    case 'url':
      try {
        const u = new URL(arg);
        return (
          /^https:\/\/[^/]/i.test(arg) &&
          u.protocol === 'https:' &&
          !u.username &&
          !u.password &&
          !/[\s\\]/.test(arg)
        );
      } catch {
        return false;
      }
    default:
      return false;
  }
}
export function parse(value) {
  const match = value.trimStart().match(/^\/([^\s]*)([\s\S]*)$/);
  if (!match || match[1].startsWith('/') || match[1].toLowerCase() === 'bot') return null;
  return { id: match[1].toLowerCase(), arg: match[2].trim(), editing: !!match[2] };
}
